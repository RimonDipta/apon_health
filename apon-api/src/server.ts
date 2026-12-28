import http from 'node:http';
import { createApp } from './app.js';
import { disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { ensureHospitalDemoData } from './config/seedHospitalDemo.js';
import {
  closeSocketServer,
  initializeSocketServer,
} from './realtime/socket.js';

const app = createApp();
const server = http.createServer(app);
initializeSocketServer(server);

let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info({ signal }, 'Graceful shutdown initiated');

  const forceExitTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing exit');
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  try {
    await closeSocketServer();
    await new Promise<void>((resolve, reject) => {
      server.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });
    await disconnectDatabase();
    logger.info('Graceful shutdown completed');
    process.exit(0);
  } catch (error) {
    logger.error({ error }, 'Error during graceful shutdown');
    process.exit(1);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

server.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, environment: env.NODE_ENV },
    `${env.APP_NAME} listening on port ${env.PORT}`,
  );
  if (env.AUTO_SEED_DEMO && env.NODE_ENV !== 'test') {
    void ensureHospitalDemoData().catch((error: unknown) => {
      logger.error({ error }, 'Failed to bootstrap hospital demo data');
    });
  }
});
