import { beforeEach, describe, expect, it } from 'vitest';
import {
  OrigenIgualADestino,
  SaldoInsuficiente,
  TransaccionNoEncontrada,
  TransaccionNoPendiente,
  UsuarioNoEncontrado,
} from '../../src/domain/errors.js';
import { pesosACentavos } from '../../src/domain/money.js';
import {
  crearServicioDeTransacciones,
  type ServicioDeTransacciones,
} from '../../src/services/transaction.service.js';
import {
  crearUnidadDeTrabajoEnMemoria,
  FalloDeInfraestructura,
  type UnidadDeTrabajoEnMemoria,
} from '../fakes/in-memory-unit-of-work.js';

const UUID_INEXISTENTE = '11111111-1111-4111-8111-111111111111';

let unidadDeTrabajo: UnidadDeTrabajoEnMemoria;
let servicio: ServicioDeTransacciones;
let ana = '';
let bruno = '';

beforeEach(() => {
  unidadDeTrabajo = crearUnidadDeTrabajoEnMemoria();
  servicio = crearServicioDeTransacciones(unidadDeTrabajo);
  ana = unidadDeTrabajo.sembrarUsuario('Ana', 'ana@test.app', pesosACentavos('100000')).id;
  bruno = unidadDeTrabajo.sembrarUsuario('Bruno', 'bruno@test.app', 0n).id;
});

describe('crear', () => {
  it('confirma y mueve el dinero cuando el monto no supera el umbral', async () => {
    const transaccion = await servicio.crear({
      origenId: ana,
      destinoId: bruno,
      monto: pesosACentavos('50000'),
    });

    expect(transaccion.estado).toBe('CONFIRMADA');
    expect(transaccion.resueltaEn).not.toBeNull();
    expect(unidadDeTrabajo.usuario(ana).balance).toBe(pesosACentavos('50000'));
    expect(unidadDeTrabajo.usuario(bruno).balance).toBe(pesosACentavos('50000'));
  });

  it('deja pendiente y reserva cuando el monto supera el umbral', async () => {
    const transaccion = await servicio.crear({
      origenId: ana,
      destinoId: bruno,
      monto: pesosACentavos('60000'),
    });

    expect(transaccion.estado).toBe('PENDIENTE');
    expect(transaccion.resueltaEn).toBeNull();
    expect(unidadDeTrabajo.usuario(ana).balance).toBe(pesosACentavos('100000'));
    expect(unidadDeTrabajo.usuario(ana).reserved).toBe(pesosACentavos('60000'));
    expect(unidadDeTrabajo.usuario(bruno).balance).toBe(0n);
  });

  it('trata el saldo reservado como no disponible', async () => {
    await servicio.crear({ origenId: ana, destinoId: bruno, monto: pesosACentavos('60000') });

    await expect(
      servicio.crear({ origenId: ana, destinoId: bruno, monto: pesosACentavos('50000') }),
    ).rejects.toThrow(SaldoInsuficiente);
  });

  it('rechaza si el origen no tiene fondos', async () => {
    await expect(
      servicio.crear({ origenId: ana, destinoId: bruno, monto: pesosACentavos('100000.01') }),
    ).rejects.toThrow(SaldoInsuficiente);
  });

  it('rechaza si el origen es igual al destino', async () => {
    await expect(
      servicio.crear({ origenId: ana, destinoId: ana, monto: pesosACentavos('1') }),
    ).rejects.toThrow(OrigenIgualADestino);
  });

  it('rechaza si el destino no existe', async () => {
    await expect(
      servicio.crear({ origenId: ana, destinoId: UUID_INEXISTENTE, monto: pesosACentavos('1') }),
    ).rejects.toThrow(UsuarioNoEncontrado);
  });

  it('deja un asiento de reserva en el libro mayor', async () => {
    await servicio.crear({ origenId: ana, destinoId: bruno, monto: pesosACentavos('60000') });

    expect(unidadDeTrabajo.asientos()).toHaveLength(1);
    expect(unidadDeTrabajo.asientos()[0]).toMatchObject({ tipo: 'RESERVA', usuarioId: ana });
  });
});

describe('aprobar', () => {
  it('mueve los fondos y libera la reserva', async () => {
    const creada = await servicio.crear({
      origenId: ana,
      destinoId: bruno,
      monto: pesosACentavos('60000'),
    });

    const aprobada = await servicio.aprobar(creada.id);

    expect(aprobada.estado).toBe('CONFIRMADA');
    expect(unidadDeTrabajo.usuario(ana).balance).toBe(pesosACentavos('40000'));
    expect(unidadDeTrabajo.usuario(ana).reserved).toBe(0n);
    expect(unidadDeTrabajo.usuario(bruno).balance).toBe(pesosACentavos('60000'));
  });

  it('no permite aprobar dos veces', async () => {
    const creada = await servicio.crear({
      origenId: ana,
      destinoId: bruno,
      monto: pesosACentavos('60000'),
    });

    await servicio.aprobar(creada.id);

    await expect(servicio.aprobar(creada.id)).rejects.toThrow(TransaccionNoPendiente);
  });

  it('no permite aprobar una transacción confirmada automáticamente', async () => {
    const creada = await servicio.crear({
      origenId: ana,
      destinoId: bruno,
      monto: pesosACentavos('1000'),
    });

    await expect(servicio.aprobar(creada.id)).rejects.toThrow(TransaccionNoPendiente);
  });

  it('falla si la transacción no existe', async () => {
    await expect(servicio.aprobar(UUID_INEXISTENTE)).rejects.toThrow(TransaccionNoEncontrada);
  });
});

describe('rechazar', () => {
  it('libera la reserva sin mover dinero', async () => {
    const creada = await servicio.crear({
      origenId: ana,
      destinoId: bruno,
      monto: pesosACentavos('60000'),
    });

    const rechazada = await servicio.rechazar(creada.id);

    expect(rechazada.estado).toBe('RECHAZADA');
    expect(unidadDeTrabajo.usuario(ana).balance).toBe(pesosACentavos('100000'));
    expect(unidadDeTrabajo.usuario(ana).reserved).toBe(0n);
    expect(unidadDeTrabajo.usuario(bruno).balance).toBe(0n);
  });

  it('devuelve el saldo al disponible', async () => {
    const creada = await servicio.crear({
      origenId: ana,
      destinoId: bruno,
      monto: pesosACentavos('60000'),
    });

    await servicio.rechazar(creada.id);

    const segunda = await servicio.crear({
      origenId: ana,
      destinoId: bruno,
      monto: pesosACentavos('50000'),
    });

    expect(segunda.estado).toBe('CONFIRMADA');
  });
});

describe('atomicidad delegada en la unidad de trabajo', () => {
  it('no deja estado parcial si falla al escribir el libro mayor', async () => {
    unidadDeTrabajo.fallarAlRegistrarAsientos(true);

    await expect(
      servicio.crear({ origenId: ana, destinoId: bruno, monto: pesosACentavos('30000') }),
    ).rejects.toThrow(FalloDeInfraestructura);

    expect(unidadDeTrabajo.usuario(ana).balance).toBe(pesosACentavos('100000'));
    expect(unidadDeTrabajo.usuario(bruno).balance).toBe(0n);
    expect(unidadDeTrabajo.asientos()).toHaveLength(0);
  });
});

describe('listarPorUsuario', () => {
  it('incluye transacciones donde el usuario es origen o destino', async () => {
    const carla = unidadDeTrabajo.sembrarUsuario('Carla', 'carla@test.app', pesosACentavos('5000'))
      .id;

    await servicio.crear({ origenId: ana, destinoId: bruno, monto: pesosACentavos('1000') });
    await servicio.crear({ origenId: carla, destinoId: ana, monto: pesosACentavos('2000') });
    await servicio.crear({ origenId: carla, destinoId: bruno, monto: pesosACentavos('3000') });

    const transacciones = await servicio.listarPorUsuario(ana, 'desc');

    expect(transacciones).toHaveLength(2);
    expect(transacciones.map((t) => t.monto)).toEqual([
      pesosACentavos('2000'),
      pesosACentavos('1000'),
    ]);
  });

  it('falla si el usuario no existe', async () => {
    await expect(servicio.listarPorUsuario(UUID_INEXISTENTE, 'desc')).rejects.toThrow(
      UsuarioNoEncontrado,
    );
  });
});
