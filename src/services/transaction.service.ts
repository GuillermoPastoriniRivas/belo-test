import {
  acreditar,
  debitarDeDisponible,
  debitarDeReserva,
  liberarReserva,
  reservar,
  type Cuenta,
} from '../domain/account.js';
import type {
  TipoDeAsiento,
  Transaccion,
  TransaccionConMovimientos,
  Usuario,
} from '../domain/entities.js';
import {
  OrigenIgualADestino,
  TransaccionNoEncontrada,
  UsuarioNoEncontrado,
} from '../domain/errors.js';
import {
  estadoInicialSegunMonto,
  exigirTransaccionPendiente,
} from '../domain/transaction-rules.js';
import type {
  NuevoAsiento,
  OrdenPorFecha,
  Repositorios,
  UnidadDeTrabajo,
} from '../ports/repositories.js';

export interface EntradaNuevaTransaccion {
  origenId: string;
  destinoId: string;
  monto: bigint;
}

export interface ServicioDeTransacciones {
  crear(entrada: EntradaNuevaTransaccion): Promise<Transaccion>;
  aprobar(transaccionId: string): Promise<Transaccion>;
  rechazar(transaccionId: string): Promise<Transaccion>;
  listarPorUsuario(usuarioId: string, orden: OrdenPorFecha): Promise<Transaccion[]>;
  obtenerConMovimientos(transaccionId: string): Promise<TransaccionConMovimientos>;
}

export function crearServicioDeTransacciones(
  unidadDeTrabajo: UnidadDeTrabajo,
): ServicioDeTransacciones {
  return {
    async crear(entrada: EntradaNuevaTransaccion): Promise<Transaccion> {
      const { origenId, destinoId, monto } = entrada;

      if (origenId === destinoId) {
        throw new OrigenIgualADestino(origenId);
      }

      return unidadDeTrabajo.ejecutar(async (repositorios) => {
        const usuarios = await repositorios.usuarios.obtenerParaActualizar([origenId, destinoId]);
        const origen = exigirUsuario(usuarios, origenId);
        const destino = exigirUsuario(usuarios, destinoId);
        const ahora = new Date();

        if (estadoInicialSegunMonto(monto) === 'PENDIENTE') {
          const origenReservado = reservar(origen, monto);

          const transaccion = await repositorios.transacciones.crear({
            origenId,
            destinoId,
            monto,
            estado: 'PENDIENTE',
            fecha: ahora,
            resueltaEn: null,
          });

          await repositorios.usuarios.actualizarCuenta(origenId, origenReservado);
          await repositorios.libroMayor.registrar([
            asiento(transaccion.id, origenId, 'RESERVA', monto, origenReservado),
          ]);

          return transaccion;
        }

        const origenDebitado = debitarDeDisponible(origen, monto);
        const destinoAcreditado = acreditar(destino, monto);

        const transaccion = await repositorios.transacciones.crear({
          origenId,
          destinoId,
          monto,
          estado: 'CONFIRMADA',
          fecha: ahora,
          resueltaEn: ahora,
        });

        await liquidar(repositorios, transaccion.id, origenId, destinoId, monto, {
          origen: origenDebitado,
          destino: destinoAcreditado,
        });

        return transaccion;
      });
    },

    async aprobar(transaccionId: string): Promise<Transaccion> {
      return unidadDeTrabajo.ejecutar(async (repositorios) => {
        const transaccion = await exigirTransaccion(repositorios, transaccionId);
        exigirTransaccionPendiente(transaccionId, transaccion.estado);

        const usuarios = await repositorios.usuarios.obtenerParaActualizar([
          transaccion.origenId,
          transaccion.destinoId,
        ]);
        const origen = exigirUsuario(usuarios, transaccion.origenId);
        const destino = exigirUsuario(usuarios, transaccion.destinoId);

        const origenDebitado = debitarDeReserva(origen, transaccion.monto);
        const destinoAcreditado = acreditar(destino, transaccion.monto);

        await liquidar(
          repositorios,
          transaccion.id,
          transaccion.origenId,
          transaccion.destinoId,
          transaccion.monto,
          { origen: origenDebitado, destino: destinoAcreditado },
        );

        return repositorios.transacciones.registrarResolucion(
          transaccionId,
          'CONFIRMADA',
          new Date(),
        );
      });
    },

    async rechazar(transaccionId: string): Promise<Transaccion> {
      return unidadDeTrabajo.ejecutar(async (repositorios) => {
        const transaccion = await exigirTransaccion(repositorios, transaccionId);
        exigirTransaccionPendiente(transaccionId, transaccion.estado);

        const usuarios = await repositorios.usuarios.obtenerParaActualizar([transaccion.origenId]);
        const origen = exigirUsuario(usuarios, transaccion.origenId);

        const origenLiberado = liberarReserva(origen, transaccion.monto);

        await repositorios.usuarios.actualizarCuenta(transaccion.origenId, origenLiberado);
        await repositorios.libroMayor.registrar([
          asiento(
            transaccion.id,
            transaccion.origenId,
            'LIBERACION',
            transaccion.monto,
            origenLiberado,
          ),
        ]);

        return repositorios.transacciones.registrarResolucion(
          transaccionId,
          'RECHAZADA',
          new Date(),
        );
      });
    },

    async listarPorUsuario(usuarioId: string, orden: OrdenPorFecha): Promise<Transaccion[]> {
      return unidadDeTrabajo.ejecutar(async (repositorios) => {
        const usuario = await repositorios.usuarios.buscarPorId(usuarioId);

        if (!usuario) {
          throw new UsuarioNoEncontrado(usuarioId);
        }

        return repositorios.transacciones.listarPorUsuario(usuarioId, orden);
      });
    },

    async obtenerConMovimientos(transaccionId: string): Promise<TransaccionConMovimientos> {
      return unidadDeTrabajo.ejecutar(async (repositorios) => {
        const transaccion = await repositorios.transacciones.buscarConMovimientos(transaccionId);

        if (!transaccion) {
          throw new TransaccionNoEncontrada(transaccionId);
        }

        return transaccion;
      });
    },
  };
}

async function liquidar(
  repositorios: Repositorios,
  transaccionId: string,
  origenId: string,
  destinoId: string,
  monto: bigint,
  cuentas: { origen: Cuenta; destino: Cuenta },
): Promise<void> {
  await repositorios.usuarios.actualizarCuenta(origenId, cuentas.origen);
  await repositorios.usuarios.actualizarCuenta(destinoId, cuentas.destino);
  await repositorios.libroMayor.registrar([
    asiento(transaccionId, origenId, 'DEBITO', monto, cuentas.origen),
    asiento(transaccionId, destinoId, 'CREDITO', monto, cuentas.destino),
  ]);
}

async function exigirTransaccion(
  repositorios: Repositorios,
  transaccionId: string,
): Promise<Transaccion> {
  const transaccion = await repositorios.transacciones.obtenerParaActualizar(transaccionId);

  if (!transaccion) {
    throw new TransaccionNoEncontrada(transaccionId);
  }

  return transaccion;
}

function exigirUsuario(usuarios: Map<string, Usuario>, usuarioId: string): Usuario {
  const usuario = usuarios.get(usuarioId);

  if (!usuario) {
    throw new UsuarioNoEncontrado(usuarioId);
  }

  return usuario;
}

function asiento(
  transaccionId: string,
  usuarioId: string,
  tipo: TipoDeAsiento,
  monto: bigint,
  cuentaResultante: Cuenta,
): NuevoAsiento {
  return {
    transaccionId,
    usuarioId,
    tipo,
    monto,
    saldoResultante: cuentaResultante.balance,
    saldoReservadoResultante: cuentaResultante.reserved,
  };
}
