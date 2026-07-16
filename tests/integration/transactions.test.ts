import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  app,
  cleanDatabase,
  closeConnection,
  createTestUser,
  createTransaction,
  readUser,
} from './helpers.js';

const NONEXISTENT_UUID = '11111111-1111-4111-8111-111111111111';

let ana = '';
let bruno = '';

beforeEach(async () => {
  await cleanDatabase();
  ana = await createTestUser('Ana', 'ana@test.app', '100000.00');
  bruno = await createTestUser('Bruno', 'bruno@test.app', '0.00');
});

afterAll(closeConnection);

describe('POST /transactions', () => {
  it('confirms a transaction of up to $50,000 on the spot and moves the money', async () => {
    const response = await createTransaction(ana, bruno, '50000.00').expect(201);

    expect(response.body).toMatchObject({
      origin: ana,
      destination: bruno,
      amount: '50000.00',
      status: 'confirmed',
    });
    expect(response.body.resolvedAt).not.toBeNull();

    expect(await readUser(ana)).toMatchObject({
      balance: '50000.00',
      reservedBalance: '0.00',
      availableBalance: '50000.00',
    });
    expect(await readUser(bruno)).toMatchObject({ balance: '50000.00' });
  });

  it('leaves a transaction above $50,000 pending and reserves the origin balance', async () => {
    const response = await createTransaction(ana, bruno, '50000.01').expect(201);

    expect(response.body).toMatchObject({ status: 'pending', resolvedAt: null });

    expect(await readUser(ana)).toMatchObject({
      balance: '100000.00',
      reservedBalance: '50000.01',
      availableBalance: '49999.99',
    });
    expect(await readUser(bruno)).toMatchObject({ balance: '0.00' });
  });

  it('rejects with 422 when the origin does not have enough balance', async () => {
    const response = await createTransaction(ana, bruno, '100000.01').expect(422);

    expect(response.body.error.code).toBe('INSUFFICIENT_BALANCE');
    expect(await readUser(ana)).toMatchObject({ balance: '100000.00' });
  });

  it('counts the reserved balance as unavailable', async () => {
    await createTransaction(ana, bruno, '60000.00').expect(201);

    const response = await createTransaction(ana, bruno, '50000.00').expect(422);

    expect(response.body.error.code).toBe('INSUFFICIENT_BALANCE');
    expect(response.body.error.details).toMatchObject({ availableCents: '4000000' });
  });

  it('rejects with 404 when the origin does not exist', async () => {
    const response = await createTransaction(NONEXISTENT_UUID, bruno, '100.00').expect(404);

    expect(response.body.error.code).toBe('USER_NOT_FOUND');
  });

  it('rejects with 404 when the destination does not exist', async () => {
    const response = await createTransaction(ana, NONEXISTENT_UUID, '100.00').expect(404);

    expect(response.body.error.code).toBe('USER_NOT_FOUND');
  });

  it('rejects with 422 when the origin equals the destination', async () => {
    const response = await createTransaction(ana, ana, '100.00').expect(422);

    expect(response.body.error.code).toBe('ORIGIN_EQUALS_DESTINATION');
  });

  it('rejects non-positive or malformed amounts with 400', async () => {
    await createTransaction(ana, bruno, '0.00').expect(400);
    await createTransaction(ana, bruno, '-100.00').expect(400);
    await createTransaction(ana, bruno, '1.234').expect(400);
    await createTransaction(ana, bruno, 'lots of money').expect(400);
  });
});

describe('PATCH /transactions/:id/approve', () => {
  it('confirms a pending transaction and moves the funds releasing the reserve', async () => {
    const created = await createTransaction(ana, bruno, '60000.00').expect(201);

    const approved = await request(app)
      .patch(`/transactions/${created.body.id}/approve`)
      .expect(200);

    expect(approved.body).toMatchObject({ status: 'confirmed' });
    expect(approved.body.resolvedAt).not.toBeNull();

    expect(await readUser(ana)).toMatchObject({
      balance: '40000.00',
      reservedBalance: '0.00',
      availableBalance: '40000.00',
    });
    expect(await readUser(bruno)).toMatchObject({ balance: '60000.00' });
  });

  it('returns 409 when the transaction is no longer pending', async () => {
    const created = await createTransaction(ana, bruno, '60000.00').expect(201);

    await request(app).patch(`/transactions/${created.body.id}/approve`).expect(200);

    const second = await request(app)
      .patch(`/transactions/${created.body.id}/approve`)
      .expect(409);

    expect(second.body.error.code).toBe('TRANSACTION_NOT_PENDING');
    expect(await readUser(bruno)).toMatchObject({ balance: '60000.00' });
  });

  it('returns 409 when approving an automatically confirmed transaction', async () => {
    const created = await createTransaction(ana, bruno, '1000.00').expect(201);

    await request(app).patch(`/transactions/${created.body.id}/approve`).expect(409);
  });

  it('returns 404 when the transaction does not exist', async () => {
    await request(app).patch(`/transactions/${NONEXISTENT_UUID}/approve`).expect(404);
  });
});

describe('PATCH /transactions/:id/reject', () => {
  it('rejects a pending transaction, releases the reserve, and does not modify balances', async () => {
    const created = await createTransaction(ana, bruno, '60000.00').expect(201);

    const rejected = await request(app)
      .patch(`/transactions/${created.body.id}/reject`)
      .expect(200);

    expect(rejected.body).toMatchObject({ status: 'rejected' });

    expect(await readUser(ana)).toMatchObject({
      balance: '100000.00',
      reservedBalance: '0.00',
      availableBalance: '100000.00',
    });
    expect(await readUser(bruno)).toMatchObject({ balance: '0.00' });
  });

  it('returns 409 when it was already rejected', async () => {
    const created = await createTransaction(ana, bruno, '60000.00').expect(201);

    await request(app).patch(`/transactions/${created.body.id}/reject`).expect(200);
    await request(app).patch(`/transactions/${created.body.id}/reject`).expect(409);
  });

  it('releases the reserve and allows spending that balance again', async () => {
    const created = await createTransaction(ana, bruno, '60000.00').expect(201);

    await createTransaction(ana, bruno, '50000.00').expect(422);
    await request(app).patch(`/transactions/${created.body.id}/reject`).expect(200);
    await createTransaction(ana, bruno, '50000.00').expect(201);

    expect(await readUser(ana)).toMatchObject({ balance: '50000.00' });
  });
});

describe('GET /transactions', () => {
  it('lists the transactions where the user is the origin or the destination, ordered by date', async () => {
    const carla = await createTestUser('Carla', 'carla@test.app', '20000.00');

    await createTransaction(ana, bruno, '1000.00').expect(201);
    await createTransaction(carla, ana, '2000.00').expect(201);
    await createTransaction(carla, bruno, '3000.00').expect(201);

    const response = await request(app).get('/transactions').query({ userId: ana }).expect(200);

    expect(response.body.total).toBe(2);

    const dates = response.body.transactions.map((t: { createdAt: string }) => t.createdAt);
    expect([...dates].sort().reverse()).toEqual(dates);

    const amounts = response.body.transactions.map((t: { amount: string }) => t.amount);
    expect(amounts).toEqual(['2000.00', '1000.00']);
  });

  it('accepts ascending order', async () => {
    await createTransaction(ana, bruno, '1000.00').expect(201);
    await createTransaction(ana, bruno, '2000.00').expect(201);

    const response = await request(app)
      .get('/transactions')
      .query({ userId: ana, order: 'asc' })
      .expect(200);

    const amounts = response.body.transactions.map((t: { amount: string }) => t.amount);
    expect(amounts).toEqual(['1000.00', '2000.00']);
  });

  it('returns 404 when the user does not exist', async () => {
    await request(app).get('/transactions').query({ userId: NONEXISTENT_UUID }).expect(404);
  });

  it('returns 400 when userId is missing', async () => {
    await request(app).get('/transactions').expect(400);
  });
});

describe('GET /transactions/:id', () => {
  it('exposes the audit trail of a direct confirmation', async () => {
    const created = await createTransaction(ana, bruno, '1000.00').expect(201);

    const detail = await request(app).get(`/transactions/${created.body.id}`).expect(200);

    expect(detail.body.entries).toHaveLength(2);
    expect(detail.body.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ user: ana, type: 'debit', balanceAfter: '99000.00' }),
        expect.objectContaining({ user: bruno, type: 'credit', balanceAfter: '1000.00' }),
      ]),
    );
  });

  it('records a reserve and then a debit/credit on approval', async () => {
    const created = await createTransaction(ana, bruno, '60000.00').expect(201);
    await request(app).patch(`/transactions/${created.body.id}/approve`).expect(200);

    const detail = await request(app).get(`/transactions/${created.body.id}`).expect(200);

    const types = detail.body.entries.map((e: { type: string }) => e.type);
    expect(types).toContain('reserve');
    expect(types).toContain('debit');
    expect(types).toContain('credit');
  });

  it('records a reserve and a release on rejection', async () => {
    const created = await createTransaction(ana, bruno, '60000.00').expect(201);
    await request(app).patch(`/transactions/${created.body.id}/reject`).expect(200);

    const detail = await request(app).get(`/transactions/${created.body.id}`).expect(200);

    const types = detail.body.entries.map((e: { type: string }) => e.type);
    expect(types).toEqual(['reserve', 'release']);
  });
});
