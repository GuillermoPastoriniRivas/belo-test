import type { Usuario } from '../domain/entities.js';
import { UsuarioNoEncontrado } from '../domain/errors.js';
import type { NuevoUsuario, UnidadDeTrabajo } from '../ports/repositories.js';

export interface ServicioDeUsuarios {
  crear(usuario: NuevoUsuario): Promise<Usuario>;
  listar(): Promise<Usuario[]>;
  obtener(usuarioId: string): Promise<Usuario>;
}

export function crearServicioDeUsuarios(unidadDeTrabajo: UnidadDeTrabajo): ServicioDeUsuarios {
  return {
    async crear(usuario: NuevoUsuario): Promise<Usuario> {
      return unidadDeTrabajo.ejecutar((repositorios) => repositorios.usuarios.crear(usuario));
    },

    async listar(): Promise<Usuario[]> {
      return unidadDeTrabajo.ejecutar((repositorios) => repositorios.usuarios.listar());
    },

    async obtener(usuarioId: string): Promise<Usuario> {
      return unidadDeTrabajo.ejecutar(async (repositorios) => {
        const usuario = await repositorios.usuarios.buscarPorId(usuarioId);

        if (!usuario) {
          throw new UsuarioNoEncontrado(usuarioId);
        }

        return usuario;
      });
    },
  };
}
