import {
  credit,
  debitFromAvailable,
  debitFromReserve,
  releaseReserve,
  reserve,
  type Account,
} from '../domain/account.js';
import type {
  LedgerEntryType,
  Transaction,
  TransactionWithEntries,
  User,
} from '../domain/entities.js';
import {
  OriginEqualsDestination,
  TransactionNotFound,
  UserNotFound,
} from '../domain/errors.js';
import {
  initialStatusForAmount,
  requirePendingTransaction,
} from '../domain/transaction-rules.js';
import type {
  DateOrder,
  NewLedgerEntry,
  Repositories,
  UnitOfWork,
} from '../ports/repositories.js';

export interface NewTransactionInput {
  originId: string;
  destinationId: string;
  amount: bigint;
}

export interface TransactionService {
  create(input: NewTransactionInput): Promise<Transaction>;
  approve(transactionId: string): Promise<Transaction>;
  reject(transactionId: string): Promise<Transaction>;
  listByUser(userId: string, order: DateOrder): Promise<Transaction[]>;
  getWithEntries(transactionId: string): Promise<TransactionWithEntries>;
}

export function createTransactionService(unitOfWork: UnitOfWork): TransactionService {
  return {
    async create(input: NewTransactionInput): Promise<Transaction> {
      const { originId, destinationId, amount } = input;

      if (originId === destinationId) {
        throw new OriginEqualsDestination(originId);
      }

      return unitOfWork.run(async (repositories) => {
        const users = await repositories.users.getForUpdate([originId, destinationId]);
        const origin = requireUser(users, originId);
        const destination = requireUser(users, destinationId);
        const now = new Date();

        if (initialStatusForAmount(amount) === 'PENDING') {
          const reservedOrigin = reserve(origin, amount);

          const transaction = await repositories.transactions.create({
            originId,
            destinationId,
            amount,
            status: 'PENDING',
            createdAt: now,
            resolvedAt: null,
          });

          await repositories.users.updateAccount(originId, reservedOrigin);
          await repositories.ledger.record([
            entry(transaction.id, originId, 'RESERVE', amount, reservedOrigin),
          ]);

          return transaction;
        }

        const debitedOrigin = debitFromAvailable(origin, amount);
        const creditedDestination = credit(destination, amount);

        const transaction = await repositories.transactions.create({
          originId,
          destinationId,
          amount,
          status: 'CONFIRMED',
          createdAt: now,
          resolvedAt: now,
        });

        await settle(repositories, transaction.id, originId, destinationId, amount, {
          origin: debitedOrigin,
          destination: creditedDestination,
        });

        return transaction;
      });
    },

    async approve(transactionId: string): Promise<Transaction> {
      return unitOfWork.run(async (repositories) => {
        const transaction = await requireTransaction(repositories, transactionId);
        requirePendingTransaction(transactionId, transaction.status);

        const users = await repositories.users.getForUpdate([
          transaction.originId,
          transaction.destinationId,
        ]);
        const origin = requireUser(users, transaction.originId);
        const destination = requireUser(users, transaction.destinationId);

        const debitedOrigin = debitFromReserve(origin, transaction.amount);
        const creditedDestination = credit(destination, transaction.amount);

        await settle(
          repositories,
          transaction.id,
          transaction.originId,
          transaction.destinationId,
          transaction.amount,
          { origin: debitedOrigin, destination: creditedDestination },
        );

        return repositories.transactions.recordResolution(
          transactionId,
          'CONFIRMED',
          new Date(),
        );
      });
    },

    async reject(transactionId: string): Promise<Transaction> {
      return unitOfWork.run(async (repositories) => {
        const transaction = await requireTransaction(repositories, transactionId);
        requirePendingTransaction(transactionId, transaction.status);

        const users = await repositories.users.getForUpdate([transaction.originId]);
        const origin = requireUser(users, transaction.originId);

        const releasedOrigin = releaseReserve(origin, transaction.amount);

        await repositories.users.updateAccount(transaction.originId, releasedOrigin);
        await repositories.ledger.record([
          entry(
            transaction.id,
            transaction.originId,
            'RELEASE',
            transaction.amount,
            releasedOrigin,
          ),
        ]);

        return repositories.transactions.recordResolution(
          transactionId,
          'REJECTED',
          new Date(),
        );
      });
    },

    async listByUser(userId: string, order: DateOrder): Promise<Transaction[]> {
      return unitOfWork.run(async (repositories) => {
        const user = await repositories.users.findById(userId);

        if (!user) {
          throw new UserNotFound(userId);
        }

        return repositories.transactions.listByUser(userId, order);
      });
    },

    async getWithEntries(transactionId: string): Promise<TransactionWithEntries> {
      return unitOfWork.run(async (repositories) => {
        const transaction = await repositories.transactions.findWithEntries(transactionId);

        if (!transaction) {
          throw new TransactionNotFound(transactionId);
        }

        return transaction;
      });
    },
  };
}

async function settle(
  repositories: Repositories,
  transactionId: string,
  originId: string,
  destinationId: string,
  amount: bigint,
  accounts: { origin: Account; destination: Account },
): Promise<void> {
  await repositories.users.updateAccount(originId, accounts.origin);
  await repositories.users.updateAccount(destinationId, accounts.destination);
  await repositories.ledger.record([
    entry(transactionId, originId, 'DEBIT', amount, accounts.origin),
    entry(transactionId, destinationId, 'CREDIT', amount, accounts.destination),
  ]);
}

async function requireTransaction(
  repositories: Repositories,
  transactionId: string,
): Promise<Transaction> {
  const transaction = await repositories.transactions.getForUpdate(transactionId);

  if (!transaction) {
    throw new TransactionNotFound(transactionId);
  }

  return transaction;
}

function requireUser(users: Map<string, User>, userId: string): User {
  const user = users.get(userId);

  if (!user) {
    throw new UserNotFound(userId);
  }

  return user;
}

function entry(
  transactionId: string,
  userId: string,
  type: LedgerEntryType,
  amount: bigint,
  resultingAccount: Account,
): NewLedgerEntry {
  return {
    transactionId,
    userId,
    type,
    amount,
    balanceAfter: resultingAccount.balance,
    reservedAfter: resultingAccount.reserved,
  };
}
