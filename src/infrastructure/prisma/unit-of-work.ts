import { ErrorDeDominio, InvarianteViolada } from '../../domain/errors.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Repositorios, UnidadDeTrabajo } from '../../ports/repositories.js';
import { crearRepositorios } from './repositories.js';

const OPCIONES_DE_TRANSACCION = {
  isolationLevel: 'ReadCommitted',
  timeout: 15_000,
  maxWait: 10_000,
} as const;

const CODIGO_CHECK_CONSTRAINT_VIOLADA = '23514';

function traducirError(error: unknown): unknown {
  if (error instanceof ErrorDeDominio) {
    return error;
  }

  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.meta?.['code'] === CODIGO_CHECK_CONSTRAINT_VIOLADA
  ) {
    return new InvarianteViolada();
  }

  return error;
}

export function crearUnidadDeTrabajo(prisma: PrismaClient): UnidadDeTrabajo {
  return {
    async ejecutar<T>(trabajo: (repositorios: Repositorios) => Promise<T>): Promise<T> {
      try {
        return await prisma.$transaction(
          (cliente) => trabajo(crearRepositorios(cliente)),
          OPCIONES_DE_TRANSACCION,
        );
      } catch (error) {
        throw traducirError(error);
      }
    },
  };
}
