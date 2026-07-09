import type { Cuenta } from '../../domain/account.js';
import { EmailYaRegistrado } from '../../domain/errors.js';
import type {
  AsientoDeLibro,
  Transaccion,
  TransaccionConMovimientos,
  Usuario,
} from '../../domain/entities.js';
import type { EstadoTransaccion } from '../../domain/transaction-rules.js';
import { Prisma } from '../../generated/prisma/client.js';
import type {
  NuevaTransaccion,
  NuevoAsiento,
  NuevoUsuario,
  OrdenPorFecha,
  Repositorios,
  RepositorioDeLibroMayor,
  RepositorioDeTransacciones,
  RepositorioDeUsuarios,
} from '../../ports/repositories.js';
import { aAsiento, aTransaccion, aUsuario } from './mappers.js';

type ClienteTransaccional = Prisma.TransactionClient;

const CODIGO_UNICIDAD_VIOLADA = 'P2002';

function crearRepositorioDeUsuarios(cliente: ClienteTransaccional): RepositorioDeUsuarios {
  return {
    async crear(usuario: NuevoUsuario): Promise<Usuario> {
      try {
        const fila = await cliente.user.create({
          data: {
            name: usuario.nombre,
            email: usuario.email,
            balance: usuario.saldoInicial,
          },
        });

        return aUsuario(fila);
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === CODIGO_UNICIDAD_VIOLADA
        ) {
          throw new EmailYaRegistrado(usuario.email);
        }

        throw error;
      }
    },

    async listar(): Promise<Usuario[]> {
      const filas = await cliente.user.findMany({ orderBy: { createdAt: 'asc' } });

      return filas.map(aUsuario);
    },

    async buscarPorId(usuarioId: string): Promise<Usuario | null> {
      const fila = await cliente.user.findUnique({ where: { id: usuarioId } });

      return fila ? aUsuario(fila) : null;
    },

    async obtenerParaActualizar(usuarioIds: string[]): Promise<Map<string, Usuario>> {
      const idsOrdenados = [...new Set(usuarioIds)].sort();

      for (const usuarioId of idsOrdenados) {
        await cliente.$queryRaw`SELECT id FROM users WHERE id = ${usuarioId}::uuid FOR UPDATE`;
      }

      const filas = await cliente.user.findMany({ where: { id: { in: idsOrdenados } } });

      return new Map(filas.map((fila) => [fila.id, aUsuario(fila)]));
    },

    async actualizarCuenta(usuarioId: string, cuenta: Cuenta): Promise<void> {
      await cliente.user.update({
        where: { id: usuarioId },
        data: { balance: cuenta.balance, reserved: cuenta.reserved },
      });
    },
  };
}

function crearRepositorioDeTransacciones(
  cliente: ClienteTransaccional,
): RepositorioDeTransacciones {
  return {
    async crear(transaccion: NuevaTransaccion): Promise<Transaccion> {
      const fila = await cliente.transaction.create({
        data: {
          originId: transaccion.origenId,
          destinationId: transaccion.destinoId,
          amount: transaccion.monto,
          status: transaccion.estado,
          createdAt: transaccion.fecha,
          resolvedAt: transaccion.resueltaEn,
        },
      });

      return aTransaccion(fila);
    },

    async obtenerParaActualizar(transaccionId: string): Promise<Transaccion | null> {
      await cliente.$queryRaw`SELECT id FROM transactions WHERE id = ${transaccionId}::uuid FOR UPDATE`;

      const fila = await cliente.transaction.findUnique({ where: { id: transaccionId } });

      return fila ? aTransaccion(fila) : null;
    },

    async buscarConMovimientos(
      transaccionId: string,
    ): Promise<TransaccionConMovimientos | null> {
      const fila = await cliente.transaction.findUnique({
        where: { id: transaccionId },
        include: { ledger: { orderBy: { createdAt: 'asc' } } },
      });

      if (!fila) {
        return null;
      }

      return { ...aTransaccion(fila), movimientos: fila.ledger.map(aAsiento) };
    },

    async listarPorUsuario(usuarioId: string, orden: OrdenPorFecha): Promise<Transaccion[]> {
      const filas = await cliente.transaction.findMany({
        where: { OR: [{ originId: usuarioId }, { destinationId: usuarioId }] },
        orderBy: [{ createdAt: orden }, { id: orden }],
      });

      return filas.map(aTransaccion);
    },

    async registrarResolucion(
      transaccionId: string,
      estado: EstadoTransaccion,
      resueltaEn: Date,
    ): Promise<Transaccion> {
      const fila = await cliente.transaction.update({
        where: { id: transaccionId },
        data: { status: estado, resolvedAt: resueltaEn },
      });

      return aTransaccion(fila);
    },
  };
}

function crearRepositorioDeLibroMayor(cliente: ClienteTransaccional): RepositorioDeLibroMayor {
  return {
    async registrar(asientos: NuevoAsiento[]): Promise<AsientoDeLibro[]> {
      const filas = await cliente.ledgerEntry.createManyAndReturn({
        data: asientos.map((asiento) => ({
          transactionId: asiento.transaccionId,
          userId: asiento.usuarioId,
          type: asiento.tipo,
          amount: asiento.monto,
          balanceAfter: asiento.saldoResultante,
          reservedAfter: asiento.saldoReservadoResultante,
        })),
      });

      return filas.map(aAsiento);
    },
  };
}

export function crearRepositorios(cliente: ClienteTransaccional): Repositorios {
  return {
    usuarios: crearRepositorioDeUsuarios(cliente),
    transacciones: crearRepositorioDeTransacciones(cliente),
    libroMayor: crearRepositorioDeLibroMayor(cliente),
  };
}
