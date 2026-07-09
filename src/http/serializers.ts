import { saldoDisponible } from '../domain/account.js';
import type {
  AsientoDeLibro,
  Transaccion,
  TransaccionConMovimientos,
  Usuario,
} from '../domain/entities.js';
import { centavosAPesos } from '../domain/money.js';

export function serializarUsuario(usuario: Usuario) {
  return {
    id: usuario.id,
    nombre: usuario.nombre,
    email: usuario.email,
    saldo: centavosAPesos(usuario.balance),
    saldoReservado: centavosAPesos(usuario.reserved),
    saldoDisponible: centavosAPesos(saldoDisponible(usuario)),
    creadoEn: usuario.creadoEn.toISOString(),
  };
}

export function serializarTransaccion(transaccion: Transaccion) {
  return {
    id: transaccion.id,
    origen: transaccion.origenId,
    destino: transaccion.destinoId,
    monto: centavosAPesos(transaccion.monto),
    estado: transaccion.estado.toLowerCase(),
    fecha: transaccion.fecha.toISOString(),
    resueltaEn: transaccion.resueltaEn?.toISOString() ?? null,
  };
}

export function serializarAsiento(asiento: AsientoDeLibro) {
  return {
    id: asiento.id,
    usuario: asiento.usuarioId,
    tipo: asiento.tipo.toLowerCase(),
    monto: centavosAPesos(asiento.monto),
    saldoResultante: centavosAPesos(asiento.saldoResultante),
    saldoReservadoResultante: centavosAPesos(asiento.saldoReservadoResultante),
    fecha: asiento.fecha.toISOString(),
  };
}

export function serializarTransaccionConMovimientos(transaccion: TransaccionConMovimientos) {
  return {
    ...serializarTransaccion(transaccion),
    movimientos: transaccion.movimientos.map(serializarAsiento),
  };
}
