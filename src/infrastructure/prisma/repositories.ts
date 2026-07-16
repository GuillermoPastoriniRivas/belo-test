import type { Account } from '../../domain/account.js';
import { EmailAlreadyRegistered } from '../../domain/errors.js';
import type {
  LedgerEntry,
  Transaction,
  TransactionWithEntries,
  User,
} from '../../domain/entities.js';
import type { TransactionStatus } from '../../domain/transaction-rules.js';
import { Prisma } from '../../generated/prisma/client.js';
import type {
  DateOrder,
  LedgerRepository,
  NewLedgerEntry,
  NewTransaction,
  NewUser,
  Repositories,
  TransactionRepository,
  UserRepository,
} from '../../ports/repositories.js';
import { toLedgerEntry, toTransaction, toUser } from './mappers.js';

type TransactionalClient = Prisma.TransactionClient;

const UNIQUE_VIOLATION_CODE = 'P2002';

function createUserRepository(client: TransactionalClient): UserRepository {
  return {
    async create(user: NewUser): Promise<User> {
      try {
        const row = await client.user.create({
          data: {
            name: user.name,
            email: user.email,
            balance: user.initialBalance,
          },
        });

        return toUser(row);
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === UNIQUE_VIOLATION_CODE
        ) {
          throw new EmailAlreadyRegistered(user.email);
        }

        throw error;
      }
    },

    async list(): Promise<User[]> {
      const rows = await client.user.findMany({ orderBy: { createdAt: 'asc' } });

      return rows.map(toUser);
    },

    async findById(userId: string): Promise<User | null> {
      const row = await client.user.findUnique({ where: { id: userId } });

      return row ? toUser(row) : null;
    },

    async getForUpdate(userIds: string[]): Promise<Map<string, User>> {
      const sortedIds = [...new Set(userIds)].sort();

      for (const userId of sortedIds) {
        await client.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      }

      const rows = await client.user.findMany({ where: { id: { in: sortedIds } } });

      return new Map(rows.map((row) => [row.id, toUser(row)]));
    },

    async updateAccount(userId: string, account: Account): Promise<void> {
      await client.user.update({
        where: { id: userId },
        data: { balance: account.balance, reserved: account.reserved },
      });
    },
  };
}

function createTransactionRepository(
  client: TransactionalClient,
): TransactionRepository {
  return {
    async create(transaction: NewTransaction): Promise<Transaction> {
      const row = await client.transaction.create({
        data: {
          originId: transaction.originId,
          destinationId: transaction.destinationId,
          amount: transaction.amount,
          status: transaction.status,
          createdAt: transaction.createdAt,
          resolvedAt: transaction.resolvedAt,
        },
      });

      return toTransaction(row);
    },

    async getForUpdate(transactionId: string): Promise<Transaction | null> {
      await client.$queryRaw`SELECT id FROM transactions WHERE id = ${transactionId}::uuid FOR UPDATE`;

      const row = await client.transaction.findUnique({ where: { id: transactionId } });

      return row ? toTransaction(row) : null;
    },

    async findWithEntries(
      transactionId: string,
    ): Promise<TransactionWithEntries | null> {
      const row = await client.transaction.findUnique({
        where: { id: transactionId },
        include: { ledger: { orderBy: { createdAt: 'asc' } } },
      });

      if (!row) {
        return null;
      }

      return { ...toTransaction(row), entries: row.ledger.map(toLedgerEntry) };
    },

    async listByUser(userId: string, order: DateOrder): Promise<Transaction[]> {
      const rows = await client.transaction.findMany({
        where: { OR: [{ originId: userId }, { destinationId: userId }] },
        orderBy: [{ createdAt: order }, { id: order }],
      });

      return rows.map(toTransaction);
    },

    async recordResolution(
      transactionId: string,
      status: TransactionStatus,
      resolvedAt: Date,
    ): Promise<Transaction> {
      const row = await client.transaction.update({
        where: { id: transactionId },
        data: { status, resolvedAt },
      });

      return toTransaction(row);
    },
  };
}

function createLedgerRepository(client: TransactionalClient): LedgerRepository {
  return {
    async record(entries: NewLedgerEntry[]): Promise<LedgerEntry[]> {
      const rows = await client.ledgerEntry.createManyAndReturn({
        data: entries.map((entry) => ({
          transactionId: entry.transactionId,
          userId: entry.userId,
          type: entry.type,
          amount: entry.amount,
          balanceAfter: entry.balanceAfter,
          reservedAfter: entry.reservedAfter,
        })),
      });

      return rows.map(toLedgerEntry);
    },
  };
}

export function createRepositories(client: TransactionalClient): Repositories {
  return {
    users: createUserRepository(client),
    transactions: createTransactionRepository(client),
    ledger: createLedgerRepository(client),
  };
}
