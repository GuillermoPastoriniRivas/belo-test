export const CENTAVOS_POR_PESO = 100n;

const IMPORTE_EN_PESOS = /^-?\d{1,15}(\.\d{1,2})?$/;

export class ImporteInvalido extends Error {
  constructor(valor: unknown) {
    super(`Importe inválido: ${String(valor)}. Se esperan pesos con hasta 2 decimales.`);
    this.name = 'ImporteInvalido';
  }
}

export function pesosACentavos(pesos: string | number): bigint {
  if (typeof pesos === 'number' && !Number.isFinite(pesos)) {
    throw new ImporteInvalido(pesos);
  }

  const texto = typeof pesos === 'number' ? pesos.toFixed(2) : pesos.trim();

  if (!IMPORTE_EN_PESOS.test(texto)) {
    throw new ImporteInvalido(pesos);
  }

  const esNegativo = texto.startsWith('-');
  const sinSigno = esNegativo ? texto.slice(1) : texto;
  const [parteEntera = '0', parteDecimal = ''] = sinSigno.split('.');

  const centavos =
    BigInt(parteEntera) * CENTAVOS_POR_PESO + BigInt(parteDecimal.padEnd(2, '0'));

  return esNegativo ? -centavos : centavos;
}

export function centavosAPesos(centavos: bigint): string {
  const esNegativo = centavos < 0n;
  const valorAbsoluto = esNegativo ? -centavos : centavos;

  const parteEntera = valorAbsoluto / CENTAVOS_POR_PESO;
  const parteDecimal = valorAbsoluto % CENTAVOS_POR_PESO;

  return `${esNegativo ? '-' : ''}${parteEntera}.${parteDecimal.toString().padStart(2, '0')}`;
}
