import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  app,
  cerrarConexion,
  crearTransaccion,
  crearUsuarioDePrueba,
  leerUsuario,
  limpiarBaseDeDatos,
  sumaDeSaldos,
} from './helpers.js';

let ana = '';
let bruno = '';

beforeEach(async () => {
  await limpiarBaseDeDatos();
  ana = await crearUsuarioDePrueba('Ana', 'ana@test.app', '100000.00');
  bruno = await crearUsuarioDePrueba('Bruno', 'bruno@test.app', '0.00');
});

afterAll(cerrarConexion);

describe('transacciones simultáneas del mismo origen', () => {
  it('nunca permite gastar más que el saldo disponible con confirmaciones automáticas', async () => {
    const intentos = 10;
    const monto = '30000.00';

    const respuestas = await Promise.all(
      Array.from({ length: intentos }, () => crearTransaccion(ana, bruno, monto)),
    );

    const confirmadas = respuestas.filter((r) => r.status === 201);
    const rechazadas = respuestas.filter((r) => r.status === 422);

    expect(confirmadas).toHaveLength(3);
    expect(rechazadas).toHaveLength(7);
    expect(rechazadas.every((r) => r.body.error.codigo === 'SALDO_INSUFICIENTE')).toBe(true);

    expect(await leerUsuario(ana)).toMatchObject({
      saldo: '10000.00',
      saldoDisponible: '10000.00',
    });
    expect(await leerUsuario(bruno)).toMatchObject({ saldo: '90000.00' });
  });

  it('nunca reserva más que el saldo disponible con transacciones pendientes', async () => {
    const intentos = 5;
    const monto = '60000.00';

    const respuestas = await Promise.all(
      Array.from({ length: intentos }, () => crearTransaccion(ana, bruno, monto)),
    );

    const pendientes = respuestas.filter((r) => r.status === 201);
    const rechazadas = respuestas.filter((r) => r.status === 422);

    expect(pendientes).toHaveLength(1);
    expect(rechazadas).toHaveLength(4);
    expect(pendientes[0]?.body.estado).toBe('pendiente');

    expect(await leerUsuario(ana)).toMatchObject({
      saldo: '100000.00',
      saldoReservado: '60000.00',
      saldoDisponible: '40000.00',
    });
  });

  it('no deja que una pendiente y una automática simultáneas superen el saldo', async () => {
    const respuestas = await Promise.all([
      crearTransaccion(ana, bruno, '60000.00'),
      crearTransaccion(ana, bruno, '50000.00'),
    ]);

    const exitosas = respuestas.filter((r) => r.status === 201);
    const totalComprometido = exitosas.reduce(
      (total, r) => total + Number(r.body.monto.replace('.', '')),
      0,
    );

    expect(totalComprometido).toBeLessThanOrEqual(10_000_000);

    const anaFinal = await leerUsuario(ana);
    expect(Number(anaFinal.saldoDisponible)).toBeGreaterThanOrEqual(0);
  });

  it('conserva el dinero total del sistema bajo carga concurrente', async () => {
    const totalInicial = await sumaDeSaldos();

    await Promise.all(
      Array.from({ length: 12 }, (_, indice) =>
        crearTransaccion(ana, bruno, indice % 2 === 0 ? '10000.00' : '20000.00'),
      ),
    );

    expect(await sumaDeSaldos()).toBe(totalInicial);
  });
});

describe('resolución simultánea de la misma transacción pendiente', () => {
  it('sólo una de dos aprobaciones concurrentes tiene efecto', async () => {
    const creada = await crearTransaccion(ana, bruno, '60000.00').expect(201);

    const respuestas = await Promise.all([
      request(app).patch(`/transactions/${creada.body.id}/approve`),
      request(app).patch(`/transactions/${creada.body.id}/approve`),
    ]);

    expect(respuestas.filter((r) => r.status === 200)).toHaveLength(1);
    expect(respuestas.filter((r) => r.status === 409)).toHaveLength(1);

    expect(await leerUsuario(bruno)).toMatchObject({ saldo: '60000.00' });
    expect(await leerUsuario(ana)).toMatchObject({
      saldo: '40000.00',
      saldoReservado: '0.00',
    });
  });

  it('aprobar y rechazar a la vez deja un único resultado coherente', async () => {
    const creada = await crearTransaccion(ana, bruno, '60000.00').expect(201);

    const respuestas = await Promise.all([
      request(app).patch(`/transactions/${creada.body.id}/approve`),
      request(app).patch(`/transactions/${creada.body.id}/reject`),
    ]);

    expect(respuestas.filter((r) => r.status === 200)).toHaveLength(1);
    expect(respuestas.filter((r) => r.status === 409)).toHaveLength(1);

    const ganadora = respuestas.find((r) => r.status === 200)!;
    const anaFinal = await leerUsuario(ana);
    const brunoFinal = await leerUsuario(bruno);

    expect(anaFinal.saldoReservado).toBe('0.00');

    if (ganadora.body.estado === 'confirmada') {
      expect(anaFinal.saldo).toBe('40000.00');
      expect(brunoFinal.saldo).toBe('60000.00');
    } else {
      expect(anaFinal.saldo).toBe('100000.00');
      expect(brunoFinal.saldo).toBe('0.00');
    }
  });

  it('mantiene el saldo del origen no negativo tras aprobar todas las pendientes posibles', async () => {
    const carla = await crearUsuarioDePrueba('Carla', 'carla@test.app', '180000.00');

    const creadas = await Promise.all([
      crearTransaccion(carla, bruno, '60000.00'),
      crearTransaccion(carla, bruno, '60000.00'),
      crearTransaccion(carla, bruno, '60000.00'),
    ]);

    const pendientes = creadas.filter((r) => r.status === 201);
    expect(pendientes).toHaveLength(3);

    const aprobaciones = await Promise.all(
      pendientes.map((r) => request(app).patch(`/transactions/${r.body.id}/approve`)),
    );

    expect(aprobaciones.every((r) => r.status === 200)).toBe(true);

    expect(await leerUsuario(carla)).toMatchObject({
      saldo: '0.00',
      saldoReservado: '0.00',
      saldoDisponible: '0.00',
    });
    expect(await leerUsuario(bruno)).toMatchObject({ saldo: '180000.00' });
  });
});
