import { describe, expect, it } from 'vitest';
import { centavosAPesos, ImporteInvalido, pesosACentavos } from '../../src/domain/money.js';

describe('pesosACentavos', () => {
  it('convierte enteros', () => {
    expect(pesosACentavos('50000')).toBe(5_000_000n);
  });

  it('convierte decimales', () => {
    expect(pesosACentavos('50000.01')).toBe(5_000_001n);
    expect(pesosACentavos('0.07')).toBe(7n);
  });

  it('completa un solo decimal a centavos', () => {
    expect(pesosACentavos('1.5')).toBe(150n);
  });

  it('acepta números además de strings', () => {
    expect(pesosACentavos(50000)).toBe(5_000_000n);
    expect(pesosACentavos(0.1)).toBe(10n);
  });

  it('no arrastra el error de punto flotante de 0.1 + 0.2', () => {
    const total = pesosACentavos(0.1) + pesosACentavos(0.2);

    expect(total).toBe(30n);
    expect(centavosAPesos(total)).toBe('0.30');
  });

  it('rechaza más de dos decimales', () => {
    expect(() => pesosACentavos('1.234')).toThrow(ImporteInvalido);
  });

  it('rechaza texto no numérico', () => {
    expect(() => pesosACentavos('mil pesos')).toThrow(ImporteInvalido);
    expect(() => pesosACentavos('')).toThrow(ImporteInvalido);
  });

  it('rechaza infinitos y NaN', () => {
    expect(() => pesosACentavos(Number.POSITIVE_INFINITY)).toThrow(ImporteInvalido);
    expect(() => pesosACentavos(Number.NaN)).toThrow(ImporteInvalido);
  });
});

describe('centavosAPesos', () => {
  it('siempre muestra dos decimales', () => {
    expect(centavosAPesos(5_000_000n)).toBe('50000.00');
    expect(centavosAPesos(7n)).toBe('0.07');
    expect(centavosAPesos(0n)).toBe('0.00');
  });

  it('es la inversa de pesosACentavos', () => {
    for (const importe of ['0.00', '0.01', '1.50', '50000.00', '123456789.99']) {
      expect(centavosAPesos(pesosACentavos(importe))).toBe(importe);
    }
  });
});
