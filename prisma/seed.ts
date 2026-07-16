import { pesosToCents } from '../src/domain/money.js';
import { closeConnection, prisma } from '../src/infrastructure/prisma/client.js';

const SAMPLE_USERS = [
  { name: 'Ana Gómez', email: 'ana@belo.app', balance: pesosToCents('150000.00') },
  { name: 'Bruno Díaz', email: 'bruno@belo.app', balance: pesosToCents('80000.00') },
  { name: 'Carla Ruiz', email: 'carla@belo.app', balance: pesosToCents('45000.50') },
  { name: 'Diego Sosa', email: 'diego@belo.app', balance: pesosToCents('0.00') },
];

async function main(): Promise<void> {
  for (const user of SAMPLE_USERS) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: {},
      create: user,
    });
  }

  const users = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } });

  console.log(`Seed complete. ${users.length} users:`);
  for (const user of users) {
    console.log(`  ${user.id}  ${user.email.padEnd(18)} $${user.balance / 100n}`);
  }
}

main()
  .then(closeConnection)
  .catch(async (error: unknown) => {
    console.error(error);
    await closeConnection();
    process.exit(1);
  });
