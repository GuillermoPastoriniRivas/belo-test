import { beforeEach, describe, expect, it } from 'vitest';
import {
  InsufficientBalance,
  OriginEqualsDestination,
  TransactionNotFound,
  TransactionNotPending,
  UserNotFound,
} from '../../src/domain/errors.js';
import { pesosToCents } from '../../src/domain/money.js';
import {
  createTransactionService,
  type TransactionService,
} from '../../src/services/transaction.service.js';
import {
  createInMemoryUnitOfWork,
  InfrastructureFailure,
  type InMemoryUnitOfWork,
} from '../fakes/in-memory-unit-of-work.js';

const NONEXISTENT_UUID = '11111111-1111-4111-8111-111111111111';

let unitOfWork: InMemoryUnitOfWork;
let service: TransactionService;
let ana = '';
let bruno = '';

beforeEach(() => {
  unitOfWork = createInMemoryUnitOfWork();
  service = createTransactionService(unitOfWork);
  ana = unitOfWork.seedUser('Ana', 'ana@test.app', pesosToCents('100000')).id;
  bruno = unitOfWork.seedUser('Bruno', 'bruno@test.app', 0n).id;
});

describe('create', () => {
  it('confirms and moves the money when the amount does not exceed the threshold', async () => {
    const transaction = await service.create({
      originId: ana,
      destinationId: bruno,
      amount: pesosToCents('50000'),
    });

    expect(transaction.status).toBe('CONFIRMED');
    expect(transaction.resolvedAt).not.toBeNull();
    expect(unitOfWork.user(ana).balance).toBe(pesosToCents('50000'));
    expect(unitOfWork.user(bruno).balance).toBe(pesosToCents('50000'));
  });

  it('leaves it pending and reserves when the amount exceeds the threshold', async () => {
    const transaction = await service.create({
      originId: ana,
      destinationId: bruno,
      amount: pesosToCents('60000'),
    });

    expect(transaction.status).toBe('PENDING');
    expect(transaction.resolvedAt).toBeNull();
    expect(unitOfWork.user(ana).balance).toBe(pesosToCents('100000'));
    expect(unitOfWork.user(ana).reserved).toBe(pesosToCents('60000'));
    expect(unitOfWork.user(bruno).balance).toBe(0n);
  });

  it('treats the reserved balance as unavailable', async () => {
    await service.create({ originId: ana, destinationId: bruno, amount: pesosToCents('60000') });

    await expect(
      service.create({ originId: ana, destinationId: bruno, amount: pesosToCents('50000') }),
    ).rejects.toThrow(InsufficientBalance);
  });

  it('rejects when the origin has no funds', async () => {
    await expect(
      service.create({ originId: ana, destinationId: bruno, amount: pesosToCents('100000.01') }),
    ).rejects.toThrow(InsufficientBalance);
  });

  it('rejects when the origin equals the destination', async () => {
    await expect(
      service.create({ originId: ana, destinationId: ana, amount: pesosToCents('1') }),
    ).rejects.toThrow(OriginEqualsDestination);
  });

  it('rejects when the destination does not exist', async () => {
    await expect(
      service.create({ originId: ana, destinationId: NONEXISTENT_UUID, amount: pesosToCents('1') }),
    ).rejects.toThrow(UserNotFound);
  });

  it('leaves a reserve entry in the ledger', async () => {
    await service.create({ originId: ana, destinationId: bruno, amount: pesosToCents('60000') });

    expect(unitOfWork.entries()).toHaveLength(1);
    expect(unitOfWork.entries()[0]).toMatchObject({ type: 'RESERVE', userId: ana });
  });
});

describe('approve', () => {
  it('moves the funds and releases the reserve', async () => {
    const created = await service.create({
      originId: ana,
      destinationId: bruno,
      amount: pesosToCents('60000'),
    });

    const approved = await service.approve(created.id);

    expect(approved.status).toBe('CONFIRMED');
    expect(unitOfWork.user(ana).balance).toBe(pesosToCents('40000'));
    expect(unitOfWork.user(ana).reserved).toBe(0n);
    expect(unitOfWork.user(bruno).balance).toBe(pesosToCents('60000'));
  });

  it('does not allow approving twice', async () => {
    const created = await service.create({
      originId: ana,
      destinationId: bruno,
      amount: pesosToCents('60000'),
    });

    await service.approve(created.id);

    await expect(service.approve(created.id)).rejects.toThrow(TransactionNotPending);
  });

  it('does not allow approving an automatically confirmed transaction', async () => {
    const created = await service.create({
      originId: ana,
      destinationId: bruno,
      amount: pesosToCents('1000'),
    });

    await expect(service.approve(created.id)).rejects.toThrow(TransactionNotPending);
  });

  it('fails when the transaction does not exist', async () => {
    await expect(service.approve(NONEXISTENT_UUID)).rejects.toThrow(TransactionNotFound);
  });
});

describe('reject', () => {
  it('releases the reserve without moving money', async () => {
    const created = await service.create({
      originId: ana,
      destinationId: bruno,
      amount: pesosToCents('60000'),
    });

    const rejected = await service.reject(created.id);

    expect(rejected.status).toBe('REJECTED');
    expect(unitOfWork.user(ana).balance).toBe(pesosToCents('100000'));
    expect(unitOfWork.user(ana).reserved).toBe(0n);
    expect(unitOfWork.user(bruno).balance).toBe(0n);
  });

  it('returns the balance to the available funds', async () => {
    const created = await service.create({
      originId: ana,
      destinationId: bruno,
      amount: pesosToCents('60000'),
    });

    await service.reject(created.id);

    const second = await service.create({
      originId: ana,
      destinationId: bruno,
      amount: pesosToCents('50000'),
    });

    expect(second.status).toBe('CONFIRMED');
  });
});

describe('atomicity delegated to the unit of work', () => {
  it('leaves no partial state when writing the ledger fails', async () => {
    unitOfWork.failOnRecordEntries(true);

    await expect(
      service.create({ originId: ana, destinationId: bruno, amount: pesosToCents('30000') }),
    ).rejects.toThrow(InfrastructureFailure);

    expect(unitOfWork.user(ana).balance).toBe(pesosToCents('100000'));
    expect(unitOfWork.user(bruno).balance).toBe(0n);
    expect(unitOfWork.entries()).toHaveLength(0);
  });
});

describe('listByUser', () => {
  it('includes transactions where the user is the origin or the destination', async () => {
    const carla = unitOfWork.seedUser('Carla', 'carla@test.app', pesosToCents('5000')).id;

    await service.create({ originId: ana, destinationId: bruno, amount: pesosToCents('1000') });
    await service.create({ originId: carla, destinationId: ana, amount: pesosToCents('2000') });
    await service.create({ originId: carla, destinationId: bruno, amount: pesosToCents('3000') });

    const transactions = await service.listByUser(ana, 'desc');

    expect(transactions).toHaveLength(2);
    expect(transactions.map((t) => t.amount)).toEqual([
      pesosToCents('2000'),
      pesosToCents('1000'),
    ]);
  });

  it('fails when the user does not exist', async () => {
    await expect(service.listByUser(NONEXISTENT_UUID, 'desc')).rejects.toThrow(UserNotFound);
  });
});
