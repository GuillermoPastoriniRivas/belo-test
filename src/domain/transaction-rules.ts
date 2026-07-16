import { TransactionNotPending } from './errors.js';
import { pesosToCents } from './money.js';

export type TransactionStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED';

export const MANUAL_APPROVAL_THRESHOLD_CENTS = pesosToCents('50000');

export function requiresManualApproval(amountCents: bigint): boolean {
  return amountCents > MANUAL_APPROVAL_THRESHOLD_CENTS;
}

export function initialStatusForAmount(amountCents: bigint): TransactionStatus {
  return requiresManualApproval(amountCents) ? 'PENDING' : 'CONFIRMED';
}

export function requirePendingTransaction(
  transactionId: string,
  currentStatus: TransactionStatus,
): void {
  if (currentStatus !== 'PENDING') {
    throw new TransactionNotPending(transactionId, currentStatus.toLowerCase());
  }
}
