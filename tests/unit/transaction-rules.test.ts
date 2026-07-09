import { describe, expect, it } from 'vitest';
import { TransaccionNoPendiente } from '../../src/domain/errors.js';
import { pesosACentavos } from '../../src/domain/money.js';
import {
  estadoInicialSegunMonto,
  exigirTransaccionPendiente,
  requiereAprobacionManual,
  UMBRAL_APROBACION_MANUAL_CENTAVOS,
} from '../../src/domain/transaction-rules.js';

const ID = '11111111-1111-4111-8111-111111111111';

describe('umbral de aprobación manual', () => {
  it('son $50.000 expresados en centavos', () => {
    expect(UMBRAL_APROBACION_MANUAL_CENTAVOS).toBe(5_000_000n);
  });
});

describe('requiereAprobacionManual', () => {
  it('no la requiere por debajo del umbral', () => {
    expect(requiereAprobacionManual(pesosACentavos('49999.99'))).toBe(false);
  });

  it('no la requiere exactamente en el umbral', () => {
    expect(requiereAprobacionManual(pesosACentavos('50000'))).toBe(false);
  });

  it('la requiere un centavo por encima del umbral', () => {
    expect(requiereAprobacionManual(pesosACentavos('50000.01'))).toBe(true);
  });
});

describe('estadoInicialSegunMonto', () => {
  it('confirma automáticamente hasta $50.000 inclusive', () => {
    expect(estadoInicialSegunMonto(pesosACentavos('1'))).toBe('CONFIRMADA');
    expect(estadoInicialSegunMonto(pesosACentavos('50000.00'))).toBe('CONFIRMADA');
  });

  it('deja pendiente por encima de $50.000', () => {
    expect(estadoInicialSegunMonto(pesosACentavos('50000.01'))).toBe('PENDIENTE');
    expect(estadoInicialSegunMonto(pesosACentavos('60000'))).toBe('PENDIENTE');
  });
});

describe('exigirTransaccionPendiente', () => {
  it('deja pasar una transacción pendiente', () => {
    expect(() => exigirTransaccionPendiente(ID, 'PENDIENTE')).not.toThrow();
  });

  it('rechaza resolver una transacción ya confirmada', () => {
    expect(() => exigirTransaccionPendiente(ID, 'CONFIRMADA')).toThrow(TransaccionNoPendiente);
  });

  it('rechaza resolver una transacción ya rechazada', () => {
    expect(() => exigirTransaccionPendiente(ID, 'RECHAZADA')).toThrow(TransaccionNoPendiente);
  });
});
