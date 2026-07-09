import type { Cuenta } from '../domain/account.js';
import type {
  AsientoDeLibro,
  TipoDeAsiento,
  Transaccion,
  TransaccionConMovimientos,
  Usuario,
} from '../domain/entities.js';
import type { EstadoTransaccion } from '../domain/transaction-rules.js';

export type OrdenPorFecha = 'asc' | 'desc';

export interface NuevoUsuario {
  nombre: string;
  email: string;
  saldoInicial: bigint;
}

export interface NuevaTransaccion {
  origenId: string;
  destinoId: string;
  monto: bigint;
  estado: EstadoTransaccion;
  fecha: Date;
  resueltaEn: Date | null;
}

export interface NuevoAsiento {
  transaccionId: string;
  usuarioId: string;
  tipo: TipoDeAsiento;
  monto: bigint;
  saldoResultante: bigint;
  saldoReservadoResultante: bigint;
}

export interface RepositorioDeUsuarios {
  crear(usuario: NuevoUsuario): Promise<Usuario>;
  listar(): Promise<Usuario[]>;
  buscarPorId(usuarioId: string): Promise<Usuario | null>;
  obtenerParaActualizar(usuarioIds: string[]): Promise<Map<string, Usuario>>;
  actualizarCuenta(usuarioId: string, cuenta: Cuenta): Promise<void>;
}

export interface RepositorioDeTransacciones {
  crear(transaccion: NuevaTransaccion): Promise<Transaccion>;
  obtenerParaActualizar(transaccionId: string): Promise<Transaccion | null>;
  buscarConMovimientos(transaccionId: string): Promise<TransaccionConMovimientos | null>;
  listarPorUsuario(usuarioId: string, orden: OrdenPorFecha): Promise<Transaccion[]>;
  registrarResolucion(
    transaccionId: string,
    estado: EstadoTransaccion,
    resueltaEn: Date,
  ): Promise<Transaccion>;
}

export interface RepositorioDeLibroMayor {
  registrar(asientos: NuevoAsiento[]): Promise<AsientoDeLibro[]>;
}

export interface Repositorios {
  readonly usuarios: RepositorioDeUsuarios;
  readonly transacciones: RepositorioDeTransacciones;
  readonly libroMayor: RepositorioDeLibroMayor;
}

export interface UnidadDeTrabajo {
  ejecutar<T>(trabajo: (repositorios: Repositorios) => Promise<T>): Promise<T>;
}
