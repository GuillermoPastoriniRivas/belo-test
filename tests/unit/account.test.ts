import { describe, expect, it } from 'vitest';
import {
  acreditar,
  debitarDeDisponible,
  debitarDeReserva,
  liberarReserva,
  reservar,
  saldoDisponible,
  type Cuenta,
} from '../../src/domain/account.js';
import {
  MontoInvalido,
  ReservaInsuficiente,
  SaldoInsuficiente,
} from '../../src/domain/errors.js';

const cuenta = (balance: bigint, reserved = 0n): Cuenta => ({ balance, reserved });

const PESOS = 100n;
const MIL = 1_000n * PESOS;

describe('saldoDisponible', () => {
  it('descuenta lo reservado del saldo total', () => {
    expect(saldoDisponible(cuenta(100n * MIL, 60n * MIL))).toBe(40n * MIL);
  });

  it('es cero cuando todo el saldo está reservado', () => {
    expect(saldoDisponible(cuenta(60n * MIL, 60n * MIL))).toBe(0n);
  });
});

describe('reservar', () => {
  it('mueve saldo a reservado sin cambiar el balance total', () => {
    const resultado = reservar(cuenta(100n * MIL), 60n * MIL);

    expect(resultado).toEqual({ balance: 100n * MIL, reserved: 60n * MIL });
  });

  it('permite reservar exactamente todo el disponible', () => {
    const resultado = reservar(cuenta(100n * MIL, 40n * MIL), 60n * MIL);

    expect(resultado.reserved).toBe(100n * MIL);
    expect(saldoDisponible(resultado)).toBe(0n);
  });

  it('rechaza reservar más que el disponible aunque el balance alcance', () => {
    expect(() => reservar(cuenta(100n * MIL, 60n * MIL), 50n * MIL)).toThrow(SaldoInsuficiente);
  });

  it('rechaza dos reservas que juntas superan el saldo', () => {
    const primera = reservar(cuenta(100n * MIL), 60n * MIL);

    expect(() => reservar(primera, 60n * MIL)).toThrow(SaldoInsuficiente);
  });

  it('acumula reservas sucesivas que entran en el saldo', () => {
    const primera = reservar(cuenta(100n * MIL), 60n * MIL);
    const segunda = reservar(primera, 40n * MIL);

    expect(segunda).toEqual({ balance: 100n * MIL, reserved: 100n * MIL });
  });

  it('rechaza montos no positivos', () => {
    expect(() => reservar(cuenta(100n * MIL), 0n)).toThrow(MontoInvalido);
    expect(() => reservar(cuenta(100n * MIL), -1n)).toThrow(MontoInvalido);
  });

  it('no muta la cuenta original', () => {
    const original = cuenta(100n * MIL);

    reservar(original, 60n * MIL);

    expect(original).toEqual({ balance: 100n * MIL, reserved: 0n });
  });
});

describe('liberarReserva', () => {
  it('devuelve el importe al disponible sin tocar el balance', () => {
    const resultado = liberarReserva(cuenta(100n * MIL, 60n * MIL), 60n * MIL);

    expect(resultado).toEqual({ balance: 100n * MIL, reserved: 0n });
    expect(saldoDisponible(resultado)).toBe(100n * MIL);
  });

  it('rechaza liberar más de lo reservado', () => {
    expect(() => liberarReserva(cuenta(100n * MIL, 10n * MIL), 60n * MIL)).toThrow(
      ReservaInsuficiente,
    );
  });
});

describe('debitarDeReserva', () => {
  it('baja balance y reservado en el mismo importe', () => {
    const resultado = debitarDeReserva(cuenta(100n * MIL, 60n * MIL), 60n * MIL);

    expect(resultado).toEqual({ balance: 40n * MIL, reserved: 0n });
  });

  it('deja el disponible intacto porque el importe ya estaba congelado', () => {
    const antes = cuenta(100n * MIL, 60n * MIL);
    const despues = debitarDeReserva(antes, 60n * MIL);

    expect(saldoDisponible(despues)).toBe(saldoDisponible(antes));
  });

  it('rechaza debitar un importe que no estaba reservado', () => {
    expect(() => debitarDeReserva(cuenta(100n * MIL), 60n * MIL)).toThrow(ReservaInsuficiente);
  });
});

describe('debitarDeDisponible', () => {
  it('baja el balance dejando el reservado intacto', () => {
    const resultado = debitarDeDisponible(cuenta(100n * MIL, 20n * MIL), 30n * MIL);

    expect(resultado).toEqual({ balance: 70n * MIL, reserved: 20n * MIL });
  });

  it('nunca deja el disponible en negativo', () => {
    expect(() => debitarDeDisponible(cuenta(100n * MIL, 80n * MIL), 30n * MIL)).toThrow(
      SaldoInsuficiente,
    );
  });
});

describe('acreditar', () => {
  it('suma al balance sin tocar el reservado', () => {
    expect(acreditar(cuenta(10n * MIL, 5n * MIL), 30n * MIL)).toEqual({
      balance: 40n * MIL,
      reserved: 5n * MIL,
    });
  });
});

describe('invariante balance >= reserved >= 0', () => {
  const operaciones = [
    { nombre: 'reservar', aplicar: (c: Cuenta) => reservar(c, 25n * MIL) },
    { nombre: 'liberarReserva', aplicar: (c: Cuenta) => liberarReserva(c, 10n * MIL) },
    { nombre: 'debitarDeReserva', aplicar: (c: Cuenta) => debitarDeReserva(c, 10n * MIL) },
    { nombre: 'debitarDeDisponible', aplicar: (c: Cuenta) => debitarDeDisponible(c, 10n * MIL) },
    { nombre: 'acreditar', aplicar: (c: Cuenta) => acreditar(c, 10n * MIL) },
  ];

  for (const { nombre, aplicar } of operaciones) {
    it(`se mantiene después de ${nombre}`, () => {
      const resultado = aplicar(cuenta(100n * MIL, 30n * MIL));

      expect(resultado.reserved >= 0n).toBe(true);
      expect(resultado.balance >= resultado.reserved).toBe(true);
    });
  }
});

describe('ciclo completo de una transacción pendiente', () => {
  it('reservar y luego aprobar equivale a debitar del disponible', () => {
    const inicial = cuenta(100n * MIL);
    const monto = 60n * MIL;

    const aprobada = debitarDeReserva(reservar(inicial, monto), monto);
    const directa = debitarDeDisponible(inicial, monto);

    expect(aprobada).toEqual(directa);
  });

  it('reservar y luego rechazar devuelve la cuenta a su estado inicial', () => {
    const inicial = cuenta(100n * MIL, 5n * MIL);
    const monto = 60n * MIL;

    expect(liberarReserva(reservar(inicial, monto), monto)).toEqual(inicial);
  });
});
