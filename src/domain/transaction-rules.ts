import { TransaccionNoPendiente } from './errors.js';
import { pesosACentavos } from './money.js';

export type EstadoTransaccion = 'PENDIENTE' | 'CONFIRMADA' | 'RECHAZADA';

export const UMBRAL_APROBACION_MANUAL_CENTAVOS = pesosACentavos('50000');

export function requiereAprobacionManual(montoCentavos: bigint): boolean {
  return montoCentavos > UMBRAL_APROBACION_MANUAL_CENTAVOS;
}

export function estadoInicialSegunMonto(montoCentavos: bigint): EstadoTransaccion {
  return requiereAprobacionManual(montoCentavos) ? 'PENDIENTE' : 'CONFIRMADA';
}

export function exigirTransaccionPendiente(
  transactionId: string,
  estadoActual: EstadoTransaccion,
): void {
  if (estadoActual !== 'PENDIENTE') {
    throw new TransaccionNoPendiente(transactionId, estadoActual.toLowerCase());
  }
}
