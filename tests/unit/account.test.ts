import { describe, expect, it } from 'vitest';
import {
  availableBalance,
  credit,
  debitFromAvailable,
  debitFromReserve,
  releaseReserve,
  reserve,
  type Account,
} from '../../src/domain/account.js';
import {
  InsufficientBalance,
  InsufficientReserve,
  InvalidAmount,
} from '../../src/domain/errors.js';

const account = (balance: bigint, reserved = 0n): Account => ({ balance, reserved });

const PESOS = 100n;
const THOUSAND = 1_000n * PESOS;

describe('availableBalance', () => {
  it('subtracts the reserved amount from the total balance', () => {
    expect(availableBalance(account(100n * THOUSAND, 60n * THOUSAND))).toBe(40n * THOUSAND);
  });

  it('is zero when the whole balance is reserved', () => {
    expect(availableBalance(account(60n * THOUSAND, 60n * THOUSAND))).toBe(0n);
  });
});

describe('reserve', () => {
  it('moves balance to reserved without changing the total balance', () => {
    const result = reserve(account(100n * THOUSAND), 60n * THOUSAND);

    expect(result).toEqual({ balance: 100n * THOUSAND, reserved: 60n * THOUSAND });
  });

  it('allows reserving exactly the whole available balance', () => {
    const result = reserve(account(100n * THOUSAND, 40n * THOUSAND), 60n * THOUSAND);

    expect(result.reserved).toBe(100n * THOUSAND);
    expect(availableBalance(result)).toBe(0n);
  });

  it('rejects reserving more than the available balance even when the total balance suffices', () => {
    expect(() => reserve(account(100n * THOUSAND, 60n * THOUSAND), 50n * THOUSAND)).toThrow(
      InsufficientBalance,
    );
  });

  it('rejects two reserves that together exceed the balance', () => {
    const first = reserve(account(100n * THOUSAND), 60n * THOUSAND);

    expect(() => reserve(first, 60n * THOUSAND)).toThrow(InsufficientBalance);
  });

  it('accumulates successive reserves that fit within the balance', () => {
    const first = reserve(account(100n * THOUSAND), 60n * THOUSAND);
    const second = reserve(first, 40n * THOUSAND);

    expect(second).toEqual({ balance: 100n * THOUSAND, reserved: 100n * THOUSAND });
  });

  it('rejects non-positive amounts', () => {
    expect(() => reserve(account(100n * THOUSAND), 0n)).toThrow(InvalidAmount);
    expect(() => reserve(account(100n * THOUSAND), -1n)).toThrow(InvalidAmount);
  });

  it('does not mutate the original account', () => {
    const original = account(100n * THOUSAND);

    reserve(original, 60n * THOUSAND);

    expect(original).toEqual({ balance: 100n * THOUSAND, reserved: 0n });
  });
});

describe('releaseReserve', () => {
  it('returns the amount to the available balance without touching the total balance', () => {
    const result = releaseReserve(account(100n * THOUSAND, 60n * THOUSAND), 60n * THOUSAND);

    expect(result).toEqual({ balance: 100n * THOUSAND, reserved: 0n });
    expect(availableBalance(result)).toBe(100n * THOUSAND);
  });

  it('rejects releasing more than what is reserved', () => {
    expect(() => releaseReserve(account(100n * THOUSAND, 10n * THOUSAND), 60n * THOUSAND)).toThrow(
      InsufficientReserve,
    );
  });
});

describe('debitFromReserve', () => {
  it('lowers balance and reserved by the same amount', () => {
    const result = debitFromReserve(account(100n * THOUSAND, 60n * THOUSAND), 60n * THOUSAND);

    expect(result).toEqual({ balance: 40n * THOUSAND, reserved: 0n });
  });

  it('leaves the available balance intact because the amount was already frozen', () => {
    const before = account(100n * THOUSAND, 60n * THOUSAND);
    const after = debitFromReserve(before, 60n * THOUSAND);

    expect(availableBalance(after)).toBe(availableBalance(before));
  });

  it('rejects debiting an amount that was not reserved', () => {
    expect(() => debitFromReserve(account(100n * THOUSAND), 60n * THOUSAND)).toThrow(
      InsufficientReserve,
    );
  });
});

describe('debitFromAvailable', () => {
  it('lowers the balance leaving the reserved amount intact', () => {
    const result = debitFromAvailable(account(100n * THOUSAND, 20n * THOUSAND), 30n * THOUSAND);

    expect(result).toEqual({ balance: 70n * THOUSAND, reserved: 20n * THOUSAND });
  });

  it('never leaves the available balance negative', () => {
    expect(() => debitFromAvailable(account(100n * THOUSAND, 80n * THOUSAND), 30n * THOUSAND)).toThrow(
      InsufficientBalance,
    );
  });
});

describe('credit', () => {
  it('adds to the balance without touching the reserved amount', () => {
    expect(credit(account(10n * THOUSAND, 5n * THOUSAND), 30n * THOUSAND)).toEqual({
      balance: 40n * THOUSAND,
      reserved: 5n * THOUSAND,
    });
  });
});

describe('invariant balance >= reserved >= 0', () => {
  const operations = [
    { name: 'reserve', apply: (a: Account) => reserve(a, 25n * THOUSAND) },
    { name: 'releaseReserve', apply: (a: Account) => releaseReserve(a, 10n * THOUSAND) },
    { name: 'debitFromReserve', apply: (a: Account) => debitFromReserve(a, 10n * THOUSAND) },
    { name: 'debitFromAvailable', apply: (a: Account) => debitFromAvailable(a, 10n * THOUSAND) },
    { name: 'credit', apply: (a: Account) => credit(a, 10n * THOUSAND) },
  ];

  for (const { name, apply } of operations) {
    it(`holds after ${name}`, () => {
      const result = apply(account(100n * THOUSAND, 30n * THOUSAND));

      expect(result.reserved >= 0n).toBe(true);
      expect(result.balance >= result.reserved).toBe(true);
    });
  }
});

describe('full lifecycle of a pending transaction', () => {
  it('reserving and then approving equals debiting from the available balance', () => {
    const initial = account(100n * THOUSAND);
    const amount = 60n * THOUSAND;

    const approved = debitFromReserve(reserve(initial, amount), amount);
    const direct = debitFromAvailable(initial, amount);

    expect(approved).toEqual(direct);
  });

  it('reserving and then rejecting returns the account to its initial state', () => {
    const initial = account(100n * THOUSAND, 5n * THOUSAND);
    const amount = 60n * THOUSAND;

    expect(releaseReserve(reserve(initial, amount), amount)).toEqual(initial);
  });
});
