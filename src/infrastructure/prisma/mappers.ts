import type { AsientoDeLibro, Transaccion, Usuario } from '../../domain/entities.js';
import type {
  LedgerEntry as FilaDeAsiento,
  Transaction as FilaDeTransaccion,
  User as FilaDeUsuario,
} from '../../generated/prisma/client.js';

export function aUsuario(fila: FilaDeUsuario): Usuario {
  return {
    id: fila.id,
    nombre: fila.name,
    email: fila.email,
    balance: fila.balance,
    reserved: fila.reserved,
    creadoEn: fila.createdAt,
  };
}

export function aTransaccion(fila: FilaDeTransaccion): Transaccion {
  return {
    id: fila.id,
    origenId: fila.originId,
    destinoId: fila.destinationId,
    monto: fila.amount,
    estado: fila.status,
    fecha: fila.createdAt,
    resueltaEn: fila.resolvedAt,
  };
}

export function aAsiento(fila: FilaDeAsiento): AsientoDeLibro {
  return {
    id: fila.id,
    transaccionId: fila.transactionId,
    usuarioId: fila.userId,
    tipo: fila.type,
    monto: fila.amount,
    saldoResultante: fila.balanceAfter,
    saldoReservadoResultante: fila.reservedAfter,
    fecha: fila.createdAt,
  };
}
