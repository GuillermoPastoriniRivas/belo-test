import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { ErrorDeDominio } from '../domain/errors.js';
import { ImporteInvalido } from '../domain/money.js';
import { env } from '../env.js';

export const rutaNoEncontrada: RequestHandler = (req, res) => {
  res.status(404).json({
    error: {
      codigo: 'RUTA_NO_ENCONTRADA',
      mensaje: `No existe la ruta ${req.method} ${req.path}.`,
    },
  });
};

export const manejadorDeErrores: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        codigo: 'VALIDACION',
        mensaje: 'La petición tiene campos inválidos.',
        campos: error.issues.map((issue) => ({
          campo: issue.path.join('.') || '(raíz)',
          mensaje: issue.message,
        })),
      },
    });

    return;
  }

  if (error instanceof ErrorDeDominio) {
    res.status(error.status).json({
      error: {
        codigo: error.codigo,
        mensaje: error.message,
        ...(Object.keys(error.detalle).length > 0 ? { detalle: error.detalle } : {}),
      },
    });

    return;
  }

  if (error instanceof ImporteInvalido) {
    res.status(400).json({ error: { codigo: 'VALIDACION', mensaje: error.message } });

    return;
  }

  console.error('Error no manejado:', error);

  res.status(500).json({
    error: {
      codigo: 'ERROR_INTERNO',
      mensaje: 'Ocurrió un error inesperado.',
      ...(env.NODE_ENV === 'development' && error instanceof Error
        ? { detalle: { mensaje: error.message } }
        : {}),
    },
  });
};
