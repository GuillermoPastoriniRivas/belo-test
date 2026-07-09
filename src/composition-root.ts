import type { Dependencias } from './app.js';
import { cerrarConexion, comprobarConexion, prisma } from './infrastructure/prisma/client.js';
import { crearUnidadDeTrabajo } from './infrastructure/prisma/unit-of-work.js';
import { crearServicioDeTransacciones } from './services/transaction.service.js';
import { crearServicioDeUsuarios } from './services/user.service.js';

export function construirDependencias(): Dependencias {
  const unidadDeTrabajo = crearUnidadDeTrabajo(prisma);

  return {
    servicioDeUsuarios: crearServicioDeUsuarios(unidadDeTrabajo),
    servicioDeTransacciones: crearServicioDeTransacciones(unidadDeTrabajo),
    comprobarSalud: comprobarConexion,
  };
}

export async function liberarDependencias(): Promise<void> {
  await cerrarConexion();
}
