import { randomUUID } from 'node:crypto';
import type { Account } from '../../src/domain/account.js';
import type {
  LedgerEntry,
  Transaction,
  TransactionWithEntries,
  User,
} from '../../src/domain/entities.js';
import { EmailAlreadyRegistered } from '../../src/domain/errors.js';
import type { TransactionStatus } from '../../src/domain/transaction-rules.js';
import type {
  DateOrder,
  NewLedgerEntry,
  NewTransaction,
  NewUser,
  Repositories,
  UnitOfWork,
} from '../../src/ports/repositories.js';

interface Store {
  users: Map<string, User>;
  transactions: Map<string, Transaction>;
  entries: LedgerEntry[];
}

export interface InMemoryUnitOfWork extends UnitOfWork {
  seedUser(name: string, email: string, balance: bigint, reserved?: bigint): User;
  user(userId: string): User;
  entries(): LedgerEntry[];
  failOnRecordEntries(active: boolean): void;
}

export class InfrastructureFailure extends Error {
  constructor() {
    super('simulated storage failure');
    this.name = 'InfrastructureFailure';
  }
}

function clone(store: Store): Store {
  return {
    users: new Map(store.users),
    transactions: new Map(store.transactions),
    entries: [...store.entries],
  };
}

export function createInMemoryUnitOfWork(): InMemoryUnitOfWork {
  let store: Store = { users: new Map(), transactions: new Map(), entries: [] };
  let shouldFailOnRecordEntries = false;
  let clock = new Date('2026-01-01T00:00:00.000Z').getTime();

  const nextDate = (): Date => new Date((clock += 1000));

  const repositories: Repositories = {
    users: {
      async create(user: NewUser): Promise<User> {
        for (const existing of store.users.values()) {
          if (existing.email === user.email) {
            throw new EmailAlreadyRegistered(user.email);
          }
        }

        const created: User = {
          id: randomUUID(),
          name: user.name,
          email: user.email,
          balance: user.initialBalance,
          reserved: 0n,
          createdAt: nextDate(),
        };

        store.users.set(created.id, created);

        return created;
      },

      async list(): Promise<User[]> {
        return [...store.users.values()];
      },

      async findById(userId: string): Promise<User | null> {
        return store.users.get(userId) ?? null;
      },

      async getForUpdate(userIds: string[]): Promise<Map<string, User>> {
        const found = new Map<string, User>();

        for (const userId of [...new Set(userIds)].sort()) {
          const user = store.users.get(userId);

          if (user) {
            found.set(userId, user);
          }
        }

        return found;
      },

      async updateAccount(userId: string, account: Account): Promise<void> {
        const user = store.users.get(userId);

        if (!user) {
          throw new InfrastructureFailure();
        }

        store.users.set(userId, {
          ...user,
          balance: account.balance,
          reserved: account.reserved,
        });
      },
    },

    transactions: {
      async create(transaction: NewTransaction): Promise<Transaction> {
        const created: Transaction = {
          id: randomUUID(),
          originId: transaction.originId,
          destinationId: transaction.destinationId,
          amount: transaction.amount,
          status: transaction.status,
          createdAt: transaction.createdAt,
          resolvedAt: transaction.resolvedAt,
        };

        store.transactions.set(created.id, created);

        return created;
      },

      async getForUpdate(transactionId: string): Promise<Transaction | null> {
        return store.transactions.get(transactionId) ?? null;
      },

      async findWithEntries(
        transactionId: string,
      ): Promise<TransactionWithEntries | null> {
        const transaction = store.transactions.get(transactionId);

        if (!transaction) {
          return null;
        }

        return {
          ...transaction,
          entries: store.entries.filter((e) => e.transactionId === transactionId),
        };
      },

      async listByUser(userId: string, order: DateOrder): Promise<Transaction[]> {
        const own = [...store.transactions.values()]
          .map((transaction, position) => ({ transaction, position }))
          .filter(
            ({ transaction }) =>
              transaction.originId === userId || transaction.destinationId === userId,
          );

        const sign = order === 'asc' ? 1 : -1;

        return own
          .sort(
            (a, b) =>
              sign * (a.transaction.createdAt.getTime() - b.transaction.createdAt.getTime()) ||
              sign * (a.position - b.position),
          )
          .map(({ transaction }) => transaction);
      },

      async recordResolution(
        transactionId: string,
        status: TransactionStatus,
        resolvedAt: Date,
      ): Promise<Transaction> {
        const transaction = store.transactions.get(transactionId);

        if (!transaction) {
          throw new InfrastructureFailure();
        }

        const resolved: Transaction = { ...transaction, status, resolvedAt };
        store.transactions.set(transactionId, resolved);

        return resolved;
      },
    },

    ledger: {
      async record(entries: NewLedgerEntry[]): Promise<LedgerEntry[]> {
        if (shouldFailOnRecordEntries) {
          throw new InfrastructureFailure();
        }

        const created = entries.map((entry) => ({
          id: randomUUID(),
          transactionId: entry.transactionId,
          userId: entry.userId,
          type: entry.type,
          amount: entry.amount,
          balanceAfter: entry.balanceAfter,
          reservedAfter: entry.reservedAfter,
          createdAt: nextDate(),
        }));

        store.entries.push(...created);

        return created;
      },
    },
  };

  return {
    async run<T>(work: (repositories: Repositories) => Promise<T>): Promise<T> {
      const backup = clone(store);

      try {
        return await work(repositories);
      } catch (error) {
        store = backup;
        throw error;
      }
    },

    seedUser(name, email, balance, reserved = 0n) {
      const user: User = {
        id: randomUUID(),
        name,
        email,
        balance,
        reserved,
        createdAt: nextDate(),
      };

      store.users.set(user.id, user);

      return user;
    },

    user(userId) {
      const user = store.users.get(userId);

      if (!user) {
        throw new InfrastructureFailure();
      }

      return user;
    },

    entries() {
      return [...store.entries];
    },

    failOnRecordEntries(active) {
      shouldFailOnRecordEntries = active;
    },
  };
}
