import { Router } from 'express';
import { cuerpoNuevoUsuario, parametroUserId } from '../http/schemas.js';
import { serializarUsuario } from '../http/serializers.js';
import type { ServicioDeUsuarios } from '../services/user.service.js';

export function crearRouterDeUsuarios(servicio: ServicioDeUsuarios): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const { nombre, email, saldoInicial } = cuerpoNuevoUsuario.parse(req.body);

    const usuario = await servicio.crear({ nombre, email, saldoInicial });

    res.status(201).json(serializarUsuario(usuario));
  });

  router.get('/', async (_req, res) => {
    const usuarios = await servicio.listar();

    res.json({ total: usuarios.length, usuarios: usuarios.map(serializarUsuario) });
  });

  router.get('/:id', async (req, res) => {
    const { id } = parametroUserId.parse(req.params);

    const usuario = await servicio.obtener(id);

    res.json(serializarUsuario(usuario));
  });

  return router;
}
