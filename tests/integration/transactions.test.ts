import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  app,
  cerrarConexion,
  crearTransaccion,
  crearUsuarioDePrueba,
  leerUsuario,
  limpiarBaseDeDatos,
} from './helpers.js';

const UUID_INEXISTENTE = '11111111-1111-4111-8111-111111111111';

let ana = '';
let bruno = '';

beforeEach(async () => {
  await limpiarBaseDeDatos();
  ana = await crearUsuarioDePrueba('Ana', 'ana@test.app', '100000.00');
  bruno = await crearUsuarioDePrueba('Bruno', 'bruno@test.app', '0.00');
});

afterAll(cerrarConexion);

describe('POST /transactions', () => {
  it('confirma en el acto una transacción de hasta $50.000 y mueve el dinero', async () => {
    const respuesta = await crearTransaccion(ana, bruno, '50000.00').expect(201);

    expect(respuesta.body).toMatchObject({
      origen: ana,
      destino: bruno,
      monto: '50000.00',
      estado: 'confirmada',
    });
    expect(respuesta.body.resueltaEn).not.toBeNull();

    expect(await leerUsuario(ana)).toMatchObject({
      saldo: '50000.00',
      saldoReservado: '0.00',
      saldoDisponible: '50000.00',
    });
    expect(await leerUsuario(bruno)).toMatchObject({ saldo: '50000.00' });
  });

  it('deja pendiente una transacción de más de $50.000 y reserva el saldo del origen', async () => {
    const respuesta = await crearTransaccion(ana, bruno, '50000.01').expect(201);

    expect(respuesta.body).toMatchObject({ estado: 'pendiente', resueltaEn: null });

    expect(await leerUsuario(ana)).toMatchObject({
      saldo: '100000.00',
      saldoReservado: '50000.01',
      saldoDisponible: '49999.99',
    });
    expect(await leerUsuario(bruno)).toMatchObject({ saldo: '0.00' });
  });

  it('rechaza con 422 si el origen no tiene saldo suficiente', async () => {
    const respuesta = await crearTransaccion(ana, bruno, '100000.01').expect(422);

    expect(respuesta.body.error.codigo).toBe('SALDO_INSUFICIENTE');
    expect(await leerUsuario(ana)).toMatchObject({ saldo: '100000.00' });
  });

  it('cuenta el saldo reservado como no disponible', async () => {
    await crearTransaccion(ana, bruno, '60000.00').expect(201);

    const respuesta = await crearTransaccion(ana, bruno, '50000.00').expect(422);

    expect(respuesta.body.error.codigo).toBe('SALDO_INSUFICIENTE');
    expect(respuesta.body.error.detalle).toMatchObject({ disponibleCentavos: '4000000' });
  });

  it('rechaza con 404 si el origen no existe', async () => {
    const respuesta = await crearTransaccion(UUID_INEXISTENTE, bruno, '100.00').expect(404);

    expect(respuesta.body.error.codigo).toBe('USUARIO_NO_ENCONTRADO');
  });

  it('rechaza con 404 si el destino no existe', async () => {
    const respuesta = await crearTransaccion(ana, UUID_INEXISTENTE, '100.00').expect(404);

    expect(respuesta.body.error.codigo).toBe('USUARIO_NO_ENCONTRADO');
  });

  it('rechaza con 422 si el origen es igual al destino', async () => {
    const respuesta = await crearTransaccion(ana, ana, '100.00').expect(422);

    expect(respuesta.body.error.codigo).toBe('ORIGEN_IGUAL_A_DESTINO');
  });

  it('rechaza con 400 montos no positivos o mal formados', async () => {
    await crearTransaccion(ana, bruno, '0.00').expect(400);
    await crearTransaccion(ana, bruno, '-100.00').expect(400);
    await crearTransaccion(ana, bruno, '1.234').expect(400);
    await crearTransaccion(ana, bruno, 'mucha plata').expect(400);
  });
});

describe('PATCH /transactions/:id/approve', () => {
  it('confirma una pendiente y mueve los fondos liberando la reserva', async () => {
    const creada = await crearTransaccion(ana, bruno, '60000.00').expect(201);

    const aprobada = await request(app)
      .patch(`/transactions/${creada.body.id}/approve`)
      .expect(200);

    expect(aprobada.body).toMatchObject({ estado: 'confirmada' });
    expect(aprobada.body.resueltaEn).not.toBeNull();

    expect(await leerUsuario(ana)).toMatchObject({
      saldo: '40000.00',
      saldoReservado: '0.00',
      saldoDisponible: '40000.00',
    });
    expect(await leerUsuario(bruno)).toMatchObject({ saldo: '60000.00' });
  });

  it('devuelve 409 si la transacción ya no está pendiente', async () => {
    const creada = await crearTransaccion(ana, bruno, '60000.00').expect(201);

    await request(app).patch(`/transactions/${creada.body.id}/approve`).expect(200);

    const segunda = await request(app)
      .patch(`/transactions/${creada.body.id}/approve`)
      .expect(409);

    expect(segunda.body.error.codigo).toBe('TRANSACCION_NO_PENDIENTE');
    expect(await leerUsuario(bruno)).toMatchObject({ saldo: '60000.00' });
  });

  it('devuelve 409 al aprobar una transacción confirmada automáticamente', async () => {
    const creada = await crearTransaccion(ana, bruno, '1000.00').expect(201);

    await request(app).patch(`/transactions/${creada.body.id}/approve`).expect(409);
  });

  it('devuelve 404 si la transacción no existe', async () => {
    await request(app).patch(`/transactions/${UUID_INEXISTENTE}/approve`).expect(404);
  });
});

describe('PATCH /transactions/:id/reject', () => {
  it('rechaza una pendiente, libera la reserva y no modifica saldos', async () => {
    const creada = await crearTransaccion(ana, bruno, '60000.00').expect(201);

    const rechazada = await request(app)
      .patch(`/transactions/${creada.body.id}/reject`)
      .expect(200);

    expect(rechazada.body).toMatchObject({ estado: 'rechazada' });

    expect(await leerUsuario(ana)).toMatchObject({
      saldo: '100000.00',
      saldoReservado: '0.00',
      saldoDisponible: '100000.00',
    });
    expect(await leerUsuario(bruno)).toMatchObject({ saldo: '0.00' });
  });

  it('devuelve 409 si ya fue rechazada', async () => {
    const creada = await crearTransaccion(ana, bruno, '60000.00').expect(201);

    await request(app).patch(`/transactions/${creada.body.id}/reject`).expect(200);
    await request(app).patch(`/transactions/${creada.body.id}/reject`).expect(409);
  });

  it('libera la reserva y permite volver a gastar ese saldo', async () => {
    const creada = await crearTransaccion(ana, bruno, '60000.00').expect(201);

    await crearTransaccion(ana, bruno, '50000.00').expect(422);
    await request(app).patch(`/transactions/${creada.body.id}/reject`).expect(200);
    await crearTransaccion(ana, bruno, '50000.00').expect(201);

    expect(await leerUsuario(ana)).toMatchObject({ saldo: '50000.00' });
  });
});

describe('GET /transactions', () => {
  it('lista las transacciones donde el usuario es origen o destino, ordenadas por fecha', async () => {
    const carla = await crearUsuarioDePrueba('Carla', 'carla@test.app', '20000.00');

    await crearTransaccion(ana, bruno, '1000.00').expect(201);
    await crearTransaccion(carla, ana, '2000.00').expect(201);
    await crearTransaccion(carla, bruno, '3000.00').expect(201);

    const respuesta = await request(app).get('/transactions').query({ userId: ana }).expect(200);

    expect(respuesta.body.total).toBe(2);

    const fechas = respuesta.body.transacciones.map((t: { fecha: string }) => t.fecha);
    expect([...fechas].sort().reverse()).toEqual(fechas);

    const montos = respuesta.body.transacciones.map((t: { monto: string }) => t.monto);
    expect(montos).toEqual(['2000.00', '1000.00']);
  });

  it('acepta orden ascendente', async () => {
    await crearTransaccion(ana, bruno, '1000.00').expect(201);
    await crearTransaccion(ana, bruno, '2000.00').expect(201);

    const respuesta = await request(app)
      .get('/transactions')
      .query({ userId: ana, orden: 'asc' })
      .expect(200);

    const montos = respuesta.body.transacciones.map((t: { monto: string }) => t.monto);
    expect(montos).toEqual(['1000.00', '2000.00']);
  });

  it('devuelve 404 si el usuario no existe', async () => {
    await request(app).get('/transactions').query({ userId: UUID_INEXISTENTE }).expect(404);
  });

  it('devuelve 400 si falta userId', async () => {
    await request(app).get('/transactions').expect(400);
  });
});

describe('GET /transactions/:id', () => {
  it('expone el rastro de auditoría de una confirmación directa', async () => {
    const creada = await crearTransaccion(ana, bruno, '1000.00').expect(201);

    const detalle = await request(app).get(`/transactions/${creada.body.id}`).expect(200);

    expect(detalle.body.movimientos).toHaveLength(2);
    expect(detalle.body.movimientos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ usuario: ana, tipo: 'debito', saldoResultante: '99000.00' }),
        expect.objectContaining({ usuario: bruno, tipo: 'credito', saldoResultante: '1000.00' }),
      ]),
    );
  });

  it('registra reserva y luego débito/crédito al aprobar', async () => {
    const creada = await crearTransaccion(ana, bruno, '60000.00').expect(201);
    await request(app).patch(`/transactions/${creada.body.id}/approve`).expect(200);

    const detalle = await request(app).get(`/transactions/${creada.body.id}`).expect(200);

    const tipos = detalle.body.movimientos.map((m: { tipo: string }) => m.tipo);
    expect(tipos).toContain('reserva');
    expect(tipos).toContain('debito');
    expect(tipos).toContain('credito');
  });

  it('registra reserva y liberación al rechazar', async () => {
    const creada = await crearTransaccion(ana, bruno, '60000.00').expect(201);
    await request(app).patch(`/transactions/${creada.body.id}/reject`).expect(200);

    const detalle = await request(app).get(`/transactions/${creada.body.id}`).expect(200);

    const tipos = detalle.body.movimientos.map((m: { tipo: string }) => m.tipo);
    expect(tipos).toEqual(['reserva', 'liberacion']);
  });
});
