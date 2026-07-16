import { describe, expect, it } from 'vitest';
import { centsToPesos, InvalidMoneyAmount, pesosToCents } from '../../src/domain/money.js';

describe('pesosToCents', () => {
  it('converts whole numbers', () => {
    expect(pesosToCents('50000')).toBe(5_000_000n);
  });

  it('converts decimals', () => {
    expect(pesosToCents('50000.01')).toBe(5_000_001n);
    expect(pesosToCents('0.07')).toBe(7n);
  });

  it('pads a single decimal to cents', () => {
    expect(pesosToCents('1.5')).toBe(150n);
  });

  it('accepts numbers as well as strings', () => {
    expect(pesosToCents(50000)).toBe(5_000_000n);
    expect(pesosToCents(0.1)).toBe(10n);
  });

  it('does not carry the 0.1 + 0.2 floating point error', () => {
    const total = pesosToCents(0.1) + pesosToCents(0.2);

    expect(total).toBe(30n);
    expect(centsToPesos(total)).toBe('0.30');
  });

  it('rejects more than two decimals', () => {
    expect(() => pesosToCents('1.234')).toThrow(InvalidMoneyAmount);
  });

  it('rejects non-numeric text', () => {
    expect(() => pesosToCents('a thousand pesos')).toThrow(InvalidMoneyAmount);
    expect(() => pesosToCents('')).toThrow(InvalidMoneyAmount);
  });

  it('rejects infinities and NaN', () => {
    expect(() => pesosToCents(Number.POSITIVE_INFINITY)).toThrow(InvalidMoneyAmount);
    expect(() => pesosToCents(Number.NaN)).toThrow(InvalidMoneyAmount);
  });
});

describe('centsToPesos', () => {
  it('always shows two decimals', () => {
    expect(centsToPesos(5_000_000n)).toBe('50000.00');
    expect(centsToPesos(7n)).toBe('0.07');
    expect(centsToPesos(0n)).toBe('0.00');
  });

  it('is the inverse of pesosToCents', () => {
    for (const amount of ['0.00', '0.01', '1.50', '50000.00', '123456789.99']) {
      expect(centsToPesos(pesosToCents(amount))).toBe(amount);
    }
  });
});
