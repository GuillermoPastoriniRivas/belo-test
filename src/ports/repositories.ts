import type { Account } from '../domain/account.js';
import type {
  LedgerEntry,
  LedgerEntryType,
  Transaction,
  TransactionWithEntries,
  User,
} from '../domain/entities.js';
import type { TransactionStatus } from '../domain/transaction-rules.js';

export type DateOrder = 'asc' | 'desc';

export interface NewUser {
  name: string;
  email: string;
  initialBalance: bigint;
}

export interface NewTransaction {
  originId: string;
  destinationId: string;
  amount: bigint;
  status: TransactionStatus;
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface NewLedgerEntry {
  transactionId: string;
  userId: string;
  type: LedgerEntryType;
  amount: bigint;
  balanceAfter: bigint;
  reservedAfter: bigint;
}

export interface UserRepository {
  create(user: NewUser): Promise<User>;
  list(): Promise<User[]>;
  findById(userId: string): Promise<User | null>;
  getForUpdate(userIds: string[]): Promise<Map<string, User>>;
  updateAccount(userId: string, account: Account): Promise<void>;
}

export interface TransactionRepository {
  create(transaction: NewTransaction): Promise<Transaction>;
  getForUpdate(transactionId: string): Promise<Transaction | null>;
  findWithEntries(transactionId: string): Promise<TransactionWithEntries | null>;
  listByUser(userId: string, order: DateOrder): Promise<Transaction[]>;
  recordResolution(
    transactionId: string,
    status: TransactionStatus,
    resolvedAt: Date,
  ): Promise<Transaction>;
}

export interface LedgerRepository {
  record(entries: NewLedgerEntry[]): Promise<LedgerEntry[]>;
}

export interface Repositories {
  readonly users: UserRepository;
  readonly transactions: TransactionRepository;
  readonly ledger: LedgerRepository;
}

export interface UnitOfWork {
  run<T>(work: (repositories: Repositories) => Promise<T>): Promise<T>;
}
