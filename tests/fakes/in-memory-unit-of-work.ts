import { randomUUID } from 'node:crypto';
import type { Cuenta } from '../../src/domain/account.js';
import type {
  AsientoDeLibro,
  Transaccion,
  TransaccionConMovimientos,
  Usuario,
} from '../../src/domain/entities.js';
import { EmailYaRegistrado } from '../../src/domain/errors.js';
import type { EstadoTransaccion } from '../../src/domain/transaction-rules.js';
import type {
  NuevaTransaccion,
  NuevoAsiento,
  NuevoUsuario,
  OrdenPorFecha,
  Repositorios,
  UnidadDeTrabajo,
} from '../../src/ports/repositories.js';

interface Almacen {
  usuarios: Map<string, Usuario>;
  transacciones: Map<string, Transaccion>;
  asientos: AsientoDeLibro[];
}

export interface UnidadDeTrabajoEnMemoria extends UnidadDeTrabajo {
  sembrarUsuario(nombre: string, email: string, balance: bigint, reserved?: bigint): Usuario;
  usuario(usuarioId: string): Usuario;
  asientos(): AsientoDeLibro[];
  fallarAlRegistrarAsientos(activo: boolean): void;
}

export class FalloDeInfraestructura extends Error {
  constructor() {
    super('fallo simulado del almacenamiento');
    this.name = 'FalloDeInfraestructura';
  }
}

function clonar(almacen: Almacen): Almacen {
  return {
    usuarios: new Map(almacen.usuarios),
    transacciones: new Map(almacen.transacciones),
    asientos: [...almacen.asientos],
  };
}

export function crearUnidadDeTrabajoEnMemoria(): UnidadDeTrabajoEnMemoria {
  let almacen: Almacen = { usuarios: new Map(), transacciones: new Map(), asientos: [] };
  let debeFallarAlRegistrarAsientos = false;
  let reloj = new Date('2026-01-01T00:00:00.000Z').getTime();

  const proximaFecha = (): Date => new Date((reloj += 1000));

  const repositorios: Repositorios = {
    usuarios: {
      async crear(usuario: NuevoUsuario): Promise<Usuario> {
        for (const existente of almacen.usuarios.values()) {
          if (existente.email === usuario.email) {
            throw new EmailYaRegistrado(usuario.email);
          }
        }

        const creado: Usuario = {
          id: randomUUID(),
          nombre: usuario.nombre,
          email: usuario.email,
          balance: usuario.saldoInicial,
          reserved: 0n,
          creadoEn: proximaFecha(),
        };

        almacen.usuarios.set(creado.id, creado);

        return creado;
      },

      async listar(): Promise<Usuario[]> {
        return [...almacen.usuarios.values()];
      },

      async buscarPorId(usuarioId: string): Promise<Usuario | null> {
        return almacen.usuarios.get(usuarioId) ?? null;
      },

      async obtenerParaActualizar(usuarioIds: string[]): Promise<Map<string, Usuario>> {
        const encontrados = new Map<string, Usuario>();

        for (const usuarioId of [...new Set(usuarioIds)].sort()) {
          const usuario = almacen.usuarios.get(usuarioId);

          if (usuario) {
            encontrados.set(usuarioId, usuario);
          }
        }

        return encontrados;
      },

      async actualizarCuenta(usuarioId: string, cuenta: Cuenta): Promise<void> {
        const usuario = almacen.usuarios.get(usuarioId);

        if (!usuario) {
          throw new FalloDeInfraestructura();
        }

        almacen.usuarios.set(usuarioId, {
          ...usuario,
          balance: cuenta.balance,
          reserved: cuenta.reserved,
        });
      },
    },

    transacciones: {
      async crear(transaccion: NuevaTransaccion): Promise<Transaccion> {
        const creada: Transaccion = {
          id: randomUUID(),
          origenId: transaccion.origenId,
          destinoId: transaccion.destinoId,
          monto: transaccion.monto,
          estado: transaccion.estado,
          fecha: transaccion.fecha,
          resueltaEn: transaccion.resueltaEn,
        };

        almacen.transacciones.set(creada.id, creada);

        return creada;
      },

      async obtenerParaActualizar(transaccionId: string): Promise<Transaccion | null> {
        return almacen.transacciones.get(transaccionId) ?? null;
      },

      async buscarConMovimientos(
        transaccionId: string,
      ): Promise<TransaccionConMovimientos | null> {
        const transaccion = almacen.transacciones.get(transaccionId);

        if (!transaccion) {
          return null;
        }

        return {
          ...transaccion,
          movimientos: almacen.asientos.filter((a) => a.transaccionId === transaccionId),
        };
      },

      async listarPorUsuario(usuarioId: string, orden: OrdenPorFecha): Promise<Transaccion[]> {
        const propias = [...almacen.transacciones.values()]
          .map((transaccion, posicion) => ({ transaccion, posicion }))
          .filter(
            ({ transaccion }) =>
              transaccion.origenId === usuarioId || transaccion.destinoId === usuarioId,
          );

        const signo = orden === 'asc' ? 1 : -1;

        return propias
          .sort(
            (a, b) =>
              signo * (a.transaccion.fecha.getTime() - b.transaccion.fecha.getTime()) ||
              signo * (a.posicion - b.posicion),
          )
          .map(({ transaccion }) => transaccion);
      },

      async registrarResolucion(
        transaccionId: string,
        estado: EstadoTransaccion,
        resueltaEn: Date,
      ): Promise<Transaccion> {
        const transaccion = almacen.transacciones.get(transaccionId);

        if (!transaccion) {
          throw new FalloDeInfraestructura();
        }

        const resuelta: Transaccion = { ...transaccion, estado, resueltaEn };
        almacen.transacciones.set(transaccionId, resuelta);

        return resuelta;
      },
    },

    libroMayor: {
      async registrar(asientos: NuevoAsiento[]): Promise<AsientoDeLibro[]> {
        if (debeFallarAlRegistrarAsientos) {
          throw new FalloDeInfraestructura();
        }

        const creados = asientos.map((asiento) => ({
          id: randomUUID(),
          transaccionId: asiento.transaccionId,
          usuarioId: asiento.usuarioId,
          tipo: asiento.tipo,
          monto: asiento.monto,
          saldoResultante: asiento.saldoResultante,
          saldoReservadoResultante: asiento.saldoReservadoResultante,
          fecha: proximaFecha(),
        }));

        almacen.asientos.push(...creados);

        return creados;
      },
    },
  };

  return {
    async ejecutar<T>(trabajo: (repositorios: Repositorios) => Promise<T>): Promise<T> {
      const respaldo = clonar(almacen);

      try {
        return await trabajo(repositorios);
      } catch (error) {
        almacen = respaldo;
        throw error;
      }
    },

    sembrarUsuario(nombre, email, balance, reserved = 0n) {
      const usuario: Usuario = {
        id: randomUUID(),
        nombre,
        email,
        balance,
        reserved,
        creadoEn: proximaFecha(),
      };

      almacen.usuarios.set(usuario.id, usuario);

      return usuario;
    },

    usuario(usuarioId) {
      const usuario = almacen.usuarios.get(usuarioId);

      if (!usuario) {
        throw new FalloDeInfraestructura();
      }

      return usuario;
    },

    asientos() {
      return [...almacen.asientos];
    },

    fallarAlRegistrarAsientos(activo) {
      debeFallarAlRegistrarAsientos = activo;
    },
  };
}
