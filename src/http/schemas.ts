import { z } from 'zod';
import { pesosToCents } from '../domain/money.js';

const pesoAmount = z.union([z.number(), z.string()]).transform((value, ctx) => {
  try {
    return pesosToCents(value);
  } catch {
    ctx.addIssue({
      code: 'custom',
      message: 'Invalid amount: expected pesos with up to 2 decimals.',
    });

    return z.NEVER;
  }
});

const positiveAmount = pesoAmount.pipe(
  z.bigint().positive('The amount must be greater than zero.'),
);

const nonNegativeBalance = pesoAmount.pipe(
  z.bigint().nonnegative('The initial balance cannot be negative.'),
);

export const newUserBody = z.object({
  name: z.string().trim().min(1, 'The name is required.').max(120),
  email: z.email('Invalid email.'),
  initialBalance: nonNegativeBalance.default(0n),
});

export const newTransactionBody = z.object({
  origin: z.uuid('The origin must be a UUID.'),
  destination: z.uuid('The destination must be a UUID.'),
  amount: positiveAmount,
});

export const transactionsQuery = z.object({
  userId: z.uuid('userId must be a UUID.'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export const idParam = z.object({
  id: z.uuid('The id must be a UUID.'),
});

export const userIdParam = z.object({
  id: z.uuid('The id must be a UUID.'),
});
