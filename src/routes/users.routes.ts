import { Router } from 'express';
import { newUserBody, userIdParam } from '../http/schemas.js';
import { serializeUser } from '../http/serializers.js';
import type { UserService } from '../services/user.service.js';

export function createUsersRouter(service: UserService): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const { name, email, initialBalance } = newUserBody.parse(req.body);

    const user = await service.create({ name, email, initialBalance });

    res.status(201).json(serializeUser(user));
  });

  router.get('/', async (_req, res) => {
    const users = await service.list();

    res.json({ total: users.length, users: users.map(serializeUser) });
  });

  router.get('/:id', async (req, res) => {
    const { id } = userIdParam.parse(req.params);

    const user = await service.get(id);

    res.json(serializeUser(user));
  });

  return router;
}
