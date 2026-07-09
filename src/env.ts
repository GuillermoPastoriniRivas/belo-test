import 'dotenv/config';
import { z } from 'zod';

const esquemaDeEntorno = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

const resultado = esquemaDeEntorno.safeParse(process.env);

if (!resultado.success) {
  const detalle = resultado.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');

  throw new Error(`Variables de entorno inválidas. Copiá .env.example a .env\n${detalle}`);
}

export const env = resultado.data;
