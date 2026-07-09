import { z } from 'zod';
import { pesosACentavos } from '../domain/money.js';

const importeEnPesos = z.union([z.number(), z.string()]).transform((valor, ctx) => {
  try {
    return pesosACentavos(valor);
  } catch {
    ctx.addIssue({
      code: 'custom',
      message: 'Importe inválido: se esperan pesos con hasta 2 decimales.',
    });

    return z.NEVER;
  }
});

const montoPositivo = importeEnPesos.pipe(
  z.bigint().positive('El monto debe ser mayor a cero.'),
);

const saldoNoNegativo = importeEnPesos.pipe(
  z.bigint().nonnegative('El saldo inicial no puede ser negativo.'),
);

export const cuerpoNuevoUsuario = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio.').max(120),
  email: z.email('Email inválido.'),
  saldoInicial: saldoNoNegativo.default(0n),
});

export const cuerpoNuevaTransaccion = z.object({
  origen: z.uuid('El origen debe ser un UUID.'),
  destino: z.uuid('El destino debe ser un UUID.'),
  monto: montoPositivo,
});

export const consultaDeTransacciones = z.object({
  userId: z.uuid('userId debe ser un UUID.'),
  orden: z.enum(['asc', 'desc']).default('desc'),
});

export const parametroId = z.object({
  id: z.uuid('El id debe ser un UUID.'),
});

export const parametroUserId = z.object({
  id: z.uuid('El id debe ser un UUID.'),
});
