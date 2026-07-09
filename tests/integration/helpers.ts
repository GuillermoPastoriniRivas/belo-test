import type { Express } from 'express';
import request from 'supertest';
import { crearApp } from '../../src/app.js';
import { construirDependencias } from '../../src/composition-root.js';
import { cerrarConexion as cerrarPrisma, prisma } from '../../src/infrastructure/prisma/client.js';

export const app: Express = crearApp(construirDependencias());

export async function limpiarBaseDeDatos(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE ledger_entries, transactions, users RESTART IDENTITY CASCADE',
  );
}

export async function cerrarConexion(): Promise<void> {
  await cerrarPrisma();
}

export async function sumaDeSaldos(): Promise<bigint> {
  const usuarios = await prisma.user.findMany({ select: { balance: true } });

  return usuarios.reduce((total, usuario) => total + usuario.balance, 0n);
}

export async function crearUsuarioDePrueba(
  nombre: string,
  email: string,
  saldoInicial: string,
): Promise<string> {
  const respuesta = await request(app)
    .post('/users')
    .send({ nombre, email, saldoInicial })
    .expect(201);

  return respuesta.body.id as string;
}

export async function leerUsuario(userId: string) {
  const respuesta = await request(app).get(`/users/${userId}`).expect(200);

  return respuesta.body as {
    saldo: string;
    saldoReservado: string;
    saldoDisponible: string;
  };
}

export function crearTransaccion(origen: string, destino: string, monto: string) {
  return request(app).post('/transactions').send({ origen, destino, monto });
}
