import { Router } from 'express';
import {
  idParam,
  newTransactionBody,
  transactionsQuery,
} from '../http/schemas.js';
import {
  serializeTransaction,
  serializeTransactionWithEntries,
} from '../http/serializers.js';
import type { TransactionService } from '../services/transaction.service.js';

export function createTransactionsRouter(service: TransactionService): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const { origin, destination, amount } = newTransactionBody.parse(req.body);

    const transaction = await service.create({
      originId: origin,
      destinationId: destination,
      amount,
    });

    res.status(201).json(serializeTransaction(transaction));
  });

  router.get('/', async (req, res) => {
    const { userId, order } = transactionsQuery.parse(req.query);

    const transactions = await service.listByUser(userId, order);

    res.json({
      userId,
      total: transactions.length,
      transactions: transactions.map(serializeTransaction),
    });
  });

  router.get('/:id', async (req, res) => {
    const { id } = idParam.parse(req.params);

    const transaction = await service.getWithEntries(id);

    res.json(serializeTransactionWithEntries(transaction));
  });

  router.patch('/:id/approve', async (req, res) => {
    const { id } = idParam.parse(req.params);

    const transaction = await service.approve(id);

    res.json(serializeTransaction(transaction));
  });

  router.patch('/:id/reject', async (req, res) => {
    const { id } = idParam.parse(req.params);

    const transaction = await service.reject(id);

    res.json(serializeTransaction(transaction));
  });

  return router;
}
