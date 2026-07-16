import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { DomainError } from '../domain/errors.js';
import { InvalidMoneyAmount } from '../domain/money.js';
import { env } from '../env.js';

export const routeNotFound: RequestHandler = (req, res) => {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route ${req.method} ${req.path} does not exist.`,
    },
  });
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION',
        message: 'The request has invalid fields.',
        fields: error.issues.map((issue) => ({
          field: issue.path.join('.') || '(root)',
          message: issue.message,
        })),
      },
    });

    return;
  }

  if (error instanceof DomainError) {
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        ...(Object.keys(error.details).length > 0 ? { details: error.details } : {}),
      },
    });

    return;
  }

  if (error instanceof InvalidMoneyAmount) {
    res.status(400).json({ error: { code: 'VALIDATION', message: error.message } });

    return;
  }

  console.error('Unhandled error:', error);

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
      ...(env.NODE_ENV === 'development' && error instanceof Error
        ? { details: { message: error.message } }
        : {}),
    },
  });
};
