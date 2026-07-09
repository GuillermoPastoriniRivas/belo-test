import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { openapiDocument } from './docs/openapi.js';
import { manejadorDeErrores, rutaNoEncontrada } from './http/error-handler.js';
import { crearRouterDeTransacciones } from './routes/transactions.routes.js';
import { crearRouterDeUsuarios } from './routes/users.routes.js';
import type { ServicioDeTransacciones } from './services/transaction.service.js';
import type { ServicioDeUsuarios } from './services/user.service.js';

export interface Dependencias {
  servicioDeUsuarios: ServicioDeUsuarios;
  servicioDeTransacciones: ServicioDeTransacciones;
  comprobarSalud: () => Promise<void>;
}

export function crearApp(dependencias: Dependencias): Express {
  const app = express();

  app.use(express.json());

  app.get('/health', async (_req, res) => {
    await dependencias.comprobarSalud();

    res.json({ estado: 'ok', baseDeDatos: 'ok' });
  });

  app.get('/openapi.json', (_req, res) => {
    res.json(openapiDocument);
  });

  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiDocument));

  app.use('/users', crearRouterDeUsuarios(dependencias.servicioDeUsuarios));
  app.use('/transactions', crearRouterDeTransacciones(dependencias.servicioDeTransacciones));

  app.use(rutaNoEncontrada);
  app.use(manejadorDeErrores);

  return app;
}
