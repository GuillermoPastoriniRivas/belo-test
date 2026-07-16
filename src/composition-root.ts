import type { Dependencies } from './app.js';
import { checkConnection, closeConnection, prisma } from './infrastructure/prisma/client.js';
import { createUnitOfWork } from './infrastructure/prisma/unit-of-work.js';
import { createTransactionService } from './services/transaction.service.js';
import { createUserService } from './services/user.service.js';

export function buildDependencies(): Dependencies {
  const unitOfWork = createUnitOfWork(prisma);

  return {
    userService: createUserService(unitOfWork),
    transactionService: createTransactionService(unitOfWork),
    checkHealth: checkConnection,
  };
}

export async function releaseDependencies(): Promise<void> {
  await closeConnection();
}
