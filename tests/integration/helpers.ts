import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { buildDependencies } from '../../src/composition-root.js';
import { closeConnection as closePrisma, prisma } from '../../src/infrastructure/prisma/client.js';

export const app: Express = createApp(buildDependencies());

export async function cleanDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE ledger_entries, transactions, users RESTART IDENTITY CASCADE',
  );
}

export async function closeConnection(): Promise<void> {
  await closePrisma();
}

export async function totalBalance(): Promise<bigint> {
  const users = await prisma.user.findMany({ select: { balance: true } });

  return users.reduce((total, user) => total + user.balance, 0n);
}

export async function createTestUser(
  name: string,
  email: string,
  initialBalance: string,
): Promise<string> {
  const response = await request(app)
    .post('/users')
    .send({ name, email, initialBalance })
    .expect(201);

  return response.body.id as string;
}

export async function readUser(userId: string) {
  const response = await request(app).get(`/users/${userId}`).expect(200);

  return response.body as {
    balance: string;
    reservedBalance: string;
    availableBalance: string;
  };
}

export function createTransaction(origin: string, destination: string, amount: string) {
  return request(app).post('/transactions').send({ origin, destination, amount });
}
