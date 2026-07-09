import type { Cuenta } from './account.js';
import type { EstadoTransaccion } from './transaction-rules.js';

export type TipoDeAsiento = 'RESERVA' | 'LIBERACION' | 'DEBITO' | 'CREDITO';

export interface Usuario extends Cuenta {
  readonly id: string;
  readonly nombre: string;
  readonly email: string;
  readonly balance: bigint;
  readonly reserved: bigint;
  readonly creadoEn: Date;
}

export interface Transaccion {
  readonly id: string;
  readonly origenId: string;
  readonly destinoId: string;
  readonly monto: bigint;
  readonly estado: EstadoTransaccion;
  readonly fecha: Date;
  readonly resueltaEn: Date | null;
}

export interface AsientoDeLibro {
  readonly id: string;
  readonly transaccionId: string;
  readonly usuarioId: string;
  readonly tipo: TipoDeAsiento;
  readonly monto: bigint;
  readonly saldoResultante: bigint;
  readonly saldoReservadoResultante: bigint;
  readonly fecha: Date;
}

export interface TransaccionConMovimientos extends Transaccion {
  readonly movimientos: readonly AsientoDeLibro[];
}
