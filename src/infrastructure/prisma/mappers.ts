import type { LedgerEntry, Transaction, User } from '../../domain/entities.js';
import type {
  LedgerEntry as LedgerEntryRow,
  Transaction as TransactionRow,
  User as UserRow,
} from '../../generated/prisma/client.js';

export function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    balance: row.balance,
    reserved: row.reserved,
    createdAt: row.createdAt,
  };
}

export function toTransaction(row: TransactionRow): Transaction {
  return {
    id: row.id,
    originId: row.originId,
    destinationId: row.destinationId,
    amount: row.amount,
    status: row.status,
    createdAt: row.createdAt,
    resolvedAt: row.resolvedAt,
  };
}

export function toLedgerEntry(row: LedgerEntryRow): LedgerEntry {
  return {
    id: row.id,
    transactionId: row.transactionId,
    userId: row.userId,
    type: row.type,
    amount: row.amount,
    balanceAfter: row.balanceAfter,
    reservedAfter: row.reservedAfter,
    createdAt: row.createdAt,
  };
}
