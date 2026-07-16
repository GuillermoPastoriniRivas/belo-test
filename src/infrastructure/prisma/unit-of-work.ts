import { DomainError, InvariantViolated } from '../../domain/errors.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Repositories, UnitOfWork } from '../../ports/repositories.js';
import { createRepositories } from './repositories.js';

const TRANSACTION_OPTIONS = {
  isolationLevel: 'ReadCommitted',
  timeout: 15_000,
  maxWait: 10_000,
} as const;

const CHECK_CONSTRAINT_VIOLATION_CODE = '23514';

function translateError(error: unknown): unknown {
  if (error instanceof DomainError) {
    return error;
  }

  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.meta?.['code'] === CHECK_CONSTRAINT_VIOLATION_CODE
  ) {
    return new InvariantViolated();
  }

  return error;
}

export function createUnitOfWork(prisma: PrismaClient): UnitOfWork {
  return {
    async run<T>(work: (repositories: Repositories) => Promise<T>): Promise<T> {
      try {
        return await prisma.$transaction(
          (client) => work(createRepositories(client)),
          TRANSACTION_OPTIONS,
        );
      } catch (error) {
        throw translateError(error);
      }
    },
  };
}
