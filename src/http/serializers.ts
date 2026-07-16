import { availableBalance } from '../domain/account.js';
import type {
  LedgerEntry,
  Transaction,
  TransactionWithEntries,
  User,
} from '../domain/entities.js';
import { centsToPesos } from '../domain/money.js';

export function serializeUser(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    balance: centsToPesos(user.balance),
    reservedBalance: centsToPesos(user.reserved),
    availableBalance: centsToPesos(availableBalance(user)),
    createdAt: user.createdAt.toISOString(),
  };
}

export function serializeTransaction(transaction: Transaction) {
  return {
    id: transaction.id,
    origin: transaction.originId,
    destination: transaction.destinationId,
    amount: centsToPesos(transaction.amount),
    status: transaction.status.toLowerCase(),
    createdAt: transaction.createdAt.toISOString(),
    resolvedAt: transaction.resolvedAt?.toISOString() ?? null,
  };
}

export function serializeLedgerEntry(entry: LedgerEntry) {
  return {
    id: entry.id,
    user: entry.userId,
    type: entry.type.toLowerCase(),
    amount: centsToPesos(entry.amount),
    balanceAfter: centsToPesos(entry.balanceAfter),
    reservedAfter: centsToPesos(entry.reservedAfter),
    createdAt: entry.createdAt.toISOString(),
  };
}

export function serializeTransactionWithEntries(transaction: TransactionWithEntries) {
  return {
    ...serializeTransaction(transaction),
    entries: transaction.entries.map(serializeLedgerEntry),
  };
}
