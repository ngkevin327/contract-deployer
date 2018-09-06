import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { DeploymentWorker } from './deployments/deployment-worker';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  const worker = app.get(DeploymentWorker);
  const logger = new Logger('DeploymentWorkerBootstrap');
  const pollIntervalMs = process.env.WORKER_POLL_INTERVAL_MS
    ? Number(process.env.WORKER_POLL_INTERVAL_MS)
    : 15000;
  let draining = false;
  let shuttingDown = false;
  let pollHandle: NodeJS.Timer | null = null;

  const drain = async () => {
    if (shuttingDown) {
      return;
    }

    if (draining) {
      logger.warn('Skipping worker poll while previous run is still draining');
      return;
    }

    draining = true;

    try {
      const processed = await worker.drainPendingQueue();

      if (processed > 0) {
        logger.log(`Processed ${processed} deployment request(s)`);
      }
    } finally {
      draining = false;
    }
  };

  await drain();
  pollHandle = setInterval(() => {
    drain().catch((error) => {
      const message = error instanceof Error ? error.message : 'unknown worker error';
      logger.error(`Worker poll failed: ${message}`);
    });
  }, pollIntervalMs);

  const shutdown = async (signal: string) => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;

    if (pollHandle) {
      clearInterval(pollHandle);
      pollHandle = null;
    }

    logger.warn(`Stopping deployment worker after ${signal}`);

    if (draining) {
      logger.warn('Waiting for active worker drain to finish before exit');
    }

    while (draining) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }

    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => {
    shutdown('SIGINT').catch((error) => {
      logger.error(error instanceof Error ? error.message : 'worker shutdown failed');
      process.exit(1);
    });
  });

  process.on('SIGTERM', () => {
    shutdown('SIGTERM').catch((error) => {
      logger.error(error instanceof Error ? error.message : 'worker shutdown failed');
      process.exit(1);
    });
  });
}

bootstrap().catch((error) => {
  const logger = new Logger('DeploymentWorkerBootstrap');
  logger.error(error instanceof Error ? error.message : 'worker bootstrap failed');
  process.exit(1);
});
