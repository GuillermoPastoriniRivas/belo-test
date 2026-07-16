import type { Account } from './account.js';
import type { TransactionStatus } from './transaction-rules.js';

export type LedgerEntryType = 'RESERVE' | 'RELEASE' | 'DEBIT' | 'CREDIT';

export interface User extends Account {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly balance: bigint;
  readonly reserved: bigint;
  readonly createdAt: Date;
}

export interface Transaction {
  readonly id: string;
  readonly originId: string;
  readonly destinationId: string;
  readonly amount: bigint;
  readonly status: TransactionStatus;
  readonly createdAt: Date;
  readonly resolvedAt: Date | null;
}

export interface LedgerEntry {
  readonly id: string;
  readonly transactionId: string;
  readonly userId: string;
  readonly type: LedgerEntryType;
  readonly amount: bigint;
  readonly balanceAfter: bigint;
  readonly reservedAfter: bigint;
  readonly createdAt: Date;
}

export interface TransactionWithEntries extends Transaction {
  readonly entries: readonly LedgerEntry[];
}
