import { MontoInvalido, ReservaInsuficiente, SaldoInsuficiente } from './errors.js';

export interface Cuenta {
  readonly balance: bigint;
  readonly reserved: bigint;
}

export function saldoDisponible(cuenta: Cuenta): bigint {
  return cuenta.balance - cuenta.reserved;
}

export function reservar(cuenta: Cuenta, monto: bigint): Cuenta {
  exigirMontoPositivo(monto);
  exigirSaldoDisponible(cuenta, monto);

  return { balance: cuenta.balance, reserved: cuenta.reserved + monto };
}

export function liberarReserva(cuenta: Cuenta, monto: bigint): Cuenta {
  exigirMontoPositivo(monto);
  exigirReservaSuficiente(cuenta, monto);

  return { balance: cuenta.balance, reserved: cuenta.reserved - monto };
}

export function debitarDeReserva(cuenta: Cuenta, monto: bigint): Cuenta {
  exigirMontoPositivo(monto);
  exigirReservaSuficiente(cuenta, monto);

  return { balance: cuenta.balance - monto, reserved: cuenta.reserved - monto };
}

export function debitarDeDisponible(cuenta: Cuenta, monto: bigint): Cuenta {
  exigirMontoPositivo(monto);
  exigirSaldoDisponible(cuenta, monto);

  return { balance: cuenta.balance - monto, reserved: cuenta.reserved };
}

export function acreditar(cuenta: Cuenta, monto: bigint): Cuenta {
  exigirMontoPositivo(monto);

  return { balance: cuenta.balance + monto, reserved: cuenta.reserved };
}

function exigirMontoPositivo(monto: bigint): void {
  if (monto <= 0n) {
    throw new MontoInvalido(monto);
  }
}

function exigirSaldoDisponible(cuenta: Cuenta, monto: bigint): void {
  const disponible = saldoDisponible(cuenta);

  if (disponible < monto) {
    throw new SaldoInsuficiente(disponible, monto);
  }
}

function exigirReservaSuficiente(cuenta: Cuenta, monto: bigint): void {
  if (cuenta.reserved < monto) {
    throw new ReservaInsuficiente(cuenta.reserved, monto);
  }
}
