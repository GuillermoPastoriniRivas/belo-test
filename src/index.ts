import { crearApp } from './app.js';
import { construirDependencias, liberarDependencias } from './composition-root.js';
import { env } from './env.js';

const app = crearApp(construirDependencias());

const servidor = app.listen(env.PORT, () => {
  console.log(`API escuchando en http://localhost:${env.PORT}`);
  console.log(`Documentación Swagger en http://localhost:${env.PORT}/docs`);
});

async function apagarOrdenadamente(senal: string): Promise<void> {
  console.log(`\n${senal} recibido, cerrando...`);

  servidor.close(() => {
    void liberarDependencias().then(() => process.exit(0));
  });

  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => void apagarOrdenadamente('SIGINT'));
process.on('SIGTERM', () => void apagarOrdenadamente('SIGTERM'));
