import { createApp } from './app.js';
import { buildDependencies, releaseDependencies } from './composition-root.js';
import { env } from './env.js';

const app = createApp(buildDependencies());

const server = app.listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
  console.log(`Swagger docs at http://localhost:${env.PORT}/docs`);
});

async function shutDownGracefully(signal: string): Promise<void> {
  console.log(`\n${signal} received, shutting down...`);

  server.close(() => {
    void releaseDependencies().then(() => process.exit(0));
  });

  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => void shutDownGracefully('SIGINT'));
process.on('SIGTERM', () => void shutDownGracefully('SIGTERM'));
