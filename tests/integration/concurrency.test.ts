import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  app,
  cleanDatabase,
  closeConnection,
  createTestUser,
  createTransaction,
  readUser,
  totalBalance,
} from './helpers.js';

let ana = '';
let bruno = '';

beforeEach(async () => {
  await cleanDatabase();
  ana = await createTestUser('Ana', 'ana@test.app', '100000.00');
  bruno = await createTestUser('Bruno', 'bruno@test.app', '0.00');
});

afterAll(closeConnection);

describe('simultaneous transactions from the same origin', () => {
  it('never allows spending more than the available balance with automatic confirmations', async () => {
    const attempts = 10;
    const amount = '30000.00';

    const responses = await Promise.all(
      Array.from({ length: attempts }, () => createTransaction(ana, bruno, amount)),
    );

    const confirmed = responses.filter((r) => r.status === 201);
    const rejected = responses.filter((r) => r.status === 422);

    expect(confirmed).toHaveLength(3);
    expect(rejected).toHaveLength(7);
    expect(rejected.every((r) => r.body.error.code === 'INSUFFICIENT_BALANCE')).toBe(true);

    expect(await readUser(ana)).toMatchObject({
      balance: '10000.00',
      availableBalance: '10000.00',
    });
    expect(await readUser(bruno)).toMatchObject({ balance: '90000.00' });
  });

  it('never reserves more than the available balance with pending transactions', async () => {
    const attempts = 5;
    const amount = '60000.00';

    const responses = await Promise.all(
      Array.from({ length: attempts }, () => createTransaction(ana, bruno, amount)),
    );

    const pending = responses.filter((r) => r.status === 201);
    const rejected = responses.filter((r) => r.status === 422);

    expect(pending).toHaveLength(1);
    expect(rejected).toHaveLength(4);
    expect(pending[0]?.body.status).toBe('pending');

    expect(await readUser(ana)).toMatchObject({
      balance: '100000.00',
      reservedBalance: '60000.00',
      availableBalance: '40000.00',
    });
  });

  it('does not let a simultaneous pending and automatic pair exceed the balance', async () => {
    const responses = await Promise.all([
      createTransaction(ana, bruno, '60000.00'),
      createTransaction(ana, bruno, '50000.00'),
    ]);

    const successful = responses.filter((r) => r.status === 201);
    const totalCommitted = successful.reduce(
      (total, r) => total + Number(r.body.amount.replace('.', '')),
      0,
    );

    expect(totalCommitted).toBeLessThanOrEqual(10_000_000);

    const finalAna = await readUser(ana);
    expect(Number(finalAna.availableBalance)).toBeGreaterThanOrEqual(0);
  });

  it('preserves the total money in the system under concurrent load', async () => {
    const initialTotal = await totalBalance();

    await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        createTransaction(ana, bruno, index % 2 === 0 ? '10000.00' : '20000.00'),
      ),
    );

    expect(await totalBalance()).toBe(initialTotal);
  });
});

describe('simultaneous resolution of the same pending transaction', () => {
  it('only one of two concurrent approvals takes effect', async () => {
    const created = await createTransaction(ana, bruno, '60000.00').expect(201);

    const responses = await Promise.all([
      request(app).patch(`/transactions/${created.body.id}/approve`),
      request(app).patch(`/transactions/${created.body.id}/approve`),
    ]);

    expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
    expect(responses.filter((r) => r.status === 409)).toHaveLength(1);

    expect(await readUser(bruno)).toMatchObject({ balance: '60000.00' });
    expect(await readUser(ana)).toMatchObject({
      balance: '40000.00',
      reservedBalance: '0.00',
    });
  });

  it('approving and rejecting at the same time leaves a single coherent outcome', async () => {
    const created = await createTransaction(ana, bruno, '60000.00').expect(201);

    const responses = await Promise.all([
      request(app).patch(`/transactions/${created.body.id}/approve`),
      request(app).patch(`/transactions/${created.body.id}/reject`),
    ]);

    expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
    expect(responses.filter((r) => r.status === 409)).toHaveLength(1);

    const winner = responses.find((r) => r.status === 200)!;
    const finalAna = await readUser(ana);
    const finalBruno = await readUser(bruno);

    expect(finalAna.reservedBalance).toBe('0.00');

    if (winner.body.status === 'confirmed') {
      expect(finalAna.balance).toBe('40000.00');
      expect(finalBruno.balance).toBe('60000.00');
    } else {
      expect(finalAna.balance).toBe('100000.00');
      expect(finalBruno.balance).toBe('0.00');
    }
  });

  it('keeps the origin balance non-negative after approving every possible pending transaction', async () => {
    const carla = await createTestUser('Carla', 'carla@test.app', '180000.00');

    const created = await Promise.all([
      createTransaction(carla, bruno, '60000.00'),
      createTransaction(carla, bruno, '60000.00'),
      createTransaction(carla, bruno, '60000.00'),
    ]);

    const pending = created.filter((r) => r.status === 201);
    expect(pending).toHaveLength(3);

    const approvals = await Promise.all(
      pending.map((r) => request(app).patch(`/transactions/${r.body.id}/approve`)),
    );

    expect(approvals.every((r) => r.status === 200)).toBe(true);

    expect(await readUser(carla)).toMatchObject({
      balance: '0.00',
      reservedBalance: '0.00',
      availableBalance: '0.00',
    });
    expect(await readUser(bruno)).toMatchObject({ balance: '180000.00' });
  });
});
