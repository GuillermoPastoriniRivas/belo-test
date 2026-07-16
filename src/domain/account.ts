import { InsufficientBalance, InsufficientReserve, InvalidAmount } from './errors.js';

export interface Account {
  readonly balance: bigint;
  readonly reserved: bigint;
}

export function availableBalance(account: Account): bigint {
  return account.balance - account.reserved;
}

export function reserve(account: Account, amount: bigint): Account {
  requirePositiveAmount(amount);
  requireAvailableBalance(account, amount);

  return { balance: account.balance, reserved: account.reserved + amount };
}

export function releaseReserve(account: Account, amount: bigint): Account {
  requirePositiveAmount(amount);
  requireSufficientReserve(account, amount);

  return { balance: account.balance, reserved: account.reserved - amount };
}

export function debitFromReserve(account: Account, amount: bigint): Account {
  requirePositiveAmount(amount);
  requireSufficientReserve(account, amount);

  return { balance: account.balance - amount, reserved: account.reserved - amount };
}

export function debitFromAvailable(account: Account, amount: bigint): Account {
  requirePositiveAmount(amount);
  requireAvailableBalance(account, amount);

  return { balance: account.balance - amount, reserved: account.reserved };
}

export function credit(account: Account, amount: bigint): Account {
  requirePositiveAmount(amount);

  return { balance: account.balance + amount, reserved: account.reserved };
}

function requirePositiveAmount(amount: bigint): void {
  if (amount <= 0n) {
    throw new InvalidAmount(amount);
  }
}

function requireAvailableBalance(account: Account, amount: bigint): void {
  const available = availableBalance(account);

  if (available < amount) {
    throw new InsufficientBalance(available, amount);
  }
}

function requireSufficientReserve(account: Account, amount: bigint): void {
  if (account.reserved < amount) {
    throw new InsufficientReserve(account.reserved, amount);
  }
}
