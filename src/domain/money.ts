export const CENTS_PER_PESO = 100n;

const PESO_AMOUNT = /^-?\d{1,15}(\.\d{1,2})?$/;

export class InvalidMoneyAmount extends Error {
  constructor(value: unknown) {
    super(`Invalid amount: ${String(value)}. Expected pesos with up to 2 decimals.`);
    this.name = 'InvalidMoneyAmount';
  }
}

export function pesosToCents(pesos: string | number): bigint {
  if (typeof pesos === 'number' && !Number.isFinite(pesos)) {
    throw new InvalidMoneyAmount(pesos);
  }

  const text = typeof pesos === 'number' ? pesos.toFixed(2) : pesos.trim();

  if (!PESO_AMOUNT.test(text)) {
    throw new InvalidMoneyAmount(pesos);
  }

  const isNegative = text.startsWith('-');
  const unsigned = isNegative ? text.slice(1) : text;
  const [integerPart = '0', decimalPart = ''] = unsigned.split('.');

  const cents =
    BigInt(integerPart) * CENTS_PER_PESO + BigInt(decimalPart.padEnd(2, '0'));

  return isNegative ? -cents : cents;
}

export function centsToPesos(cents: bigint): string {
  const isNegative = cents < 0n;
  const absoluteValue = isNegative ? -cents : cents;

  const integerPart = absoluteValue / CENTS_PER_PESO;
  const decimalPart = absoluteValue % CENTS_PER_PESO;

  return `${isNegative ? '-' : ''}${integerPart}.${decimalPart.toString().padStart(2, '0')}`;
}
