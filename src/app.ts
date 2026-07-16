import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { openapiDocument } from './docs/openapi.js';
import { errorHandler, routeNotFound } from './http/error-handler.js';
import { createTransactionsRouter } from './routes/transactions.routes.js';
import { createUsersRouter } from './routes/users.routes.js';
import type { TransactionService } from './services/transaction.service.js';
import type { UserService } from './services/user.service.js';

export interface Dependencies {
  userService: UserService;
  transactionService: TransactionService;
  checkHealth: () => Promise<void>;
}

export function createApp(dependencies: Dependencies): Express {
  const app = express();

  app.use(express.json());

  app.get('/health', async (_req, res) => {
    await dependencies.checkHealth();

    res.json({ status: 'ok', database: 'ok' });
  });

  app.get('/openapi.json', (_req, res) => {
    res.json(openapiDocument);
  });

  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiDocument));

  app.use('/users', createUsersRouter(dependencies.userService));
  app.use('/transactions', createTransactionsRouter(dependencies.transactionService));

  app.use(routeNotFound);
  app.use(errorHandler);

  return app;
}
