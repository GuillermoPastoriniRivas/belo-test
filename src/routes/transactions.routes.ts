import { Router } from 'express';
import {
  consultaDeTransacciones,
  cuerpoNuevaTransaccion,
  parametroId,
} from '../http/schemas.js';
import {
  serializarTransaccion,
  serializarTransaccionConMovimientos,
} from '../http/serializers.js';
import type { ServicioDeTransacciones } from '../services/transaction.service.js';

export function crearRouterDeTransacciones(servicio: ServicioDeTransacciones): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const { origen, destino, monto } = cuerpoNuevaTransaccion.parse(req.body);

    const transaccion = await servicio.crear({ origenId: origen, destinoId: destino, monto });

    res.status(201).json(serializarTransaccion(transaccion));
  });

  router.get('/', async (req, res) => {
    const { userId, orden } = consultaDeTransacciones.parse(req.query);

    const transacciones = await servicio.listarPorUsuario(userId, orden);

    res.json({
      userId,
      total: transacciones.length,
      transacciones: transacciones.map(serializarTransaccion),
    });
  });

  router.get('/:id', async (req, res) => {
    const { id } = parametroId.parse(req.params);

    const transaccion = await servicio.obtenerConMovimientos(id);

    res.json(serializarTransaccionConMovimientos(transaccion));
  });

  router.patch('/:id/approve', async (req, res) => {
    const { id } = parametroId.parse(req.params);

    const transaccion = await servicio.aprobar(id);

    res.json(serializarTransaccion(transaccion));
  });

  router.patch('/:id/reject', async (req, res) => {
    const { id } = parametroId.parse(req.params);

    const transaccion = await servicio.rechazar(id);

    res.json(serializarTransaccion(transaccion));
  });

  return router;
}
