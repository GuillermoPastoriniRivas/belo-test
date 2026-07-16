import { describe, expect, it } from 'vitest';
import { TransactionNotPending } from '../../src/domain/errors.js';
import { pesosToCents } from '../../src/domain/money.js';
import {
  initialStatusForAmount,
  MANUAL_APPROVAL_THRESHOLD_CENTS,
  requirePendingTransaction,
  requiresManualApproval,
} from '../../src/domain/transaction-rules.js';

const ID = '11111111-1111-4111-8111-111111111111';

describe('manual approval threshold', () => {
  it('is $50,000 expressed in cents', () => {
    expect(MANUAL_APPROVAL_THRESHOLD_CENTS).toBe(5_000_000n);
  });
});

describe('requiresManualApproval', () => {
  it('does not require it below the threshold', () => {
    expect(requiresManualApproval(pesosToCents('49999.99'))).toBe(false);
  });

  it('does not require it exactly at the threshold', () => {
    expect(requiresManualApproval(pesosToCents('50000'))).toBe(false);
  });

  it('requires it one cent above the threshold', () => {
    expect(requiresManualApproval(pesosToCents('50000.01'))).toBe(true);
  });
});

describe('initialStatusForAmount', () => {
  it('confirms automatically up to and including $50,000', () => {
    expect(initialStatusForAmount(pesosToCents('1'))).toBe('CONFIRMED');
    expect(initialStatusForAmount(pesosToCents('50000.00'))).toBe('CONFIRMED');
  });

  it('leaves it pending above $50,000', () => {
    expect(initialStatusForAmount(pesosToCents('50000.01'))).toBe('PENDING');
    expect(initialStatusForAmount(pesosToCents('60000'))).toBe('PENDING');
  });
});

describe('requirePendingTransaction', () => {
  it('lets a pending transaction through', () => {
    expect(() => requirePendingTransaction(ID, 'PENDING')).not.toThrow();
  });

  it('rejects resolving an already confirmed transaction', () => {
    expect(() => requirePendingTransaction(ID, 'CONFIRMED')).toThrow(TransactionNotPending);
  });

  it('rejects resolving an already rejected transaction', () => {
    expect(() => requirePendingTransaction(ID, 'REJECTED')).toThrow(TransactionNotPending);
  });
});
