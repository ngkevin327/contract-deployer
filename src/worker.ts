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

  const drain = async () => {
    if (draining) {
      logger.warn('Skipping worker poll while previous run is still draining');
      return;
    }

    draining = true;
    const processed = await worker.drainPendingQueue();

    if (processed > 0) {
      logger.log(`Processed ${processed} deployment request(s)`);
    }
    draining = false;
  };

  await drain();
  setInterval(() => {
    drain().catch((error) => {
      const message = error instanceof Error ? error.message : 'unknown worker error';
      logger.error(`Worker poll failed: ${message}`);
    });
  }, pollIntervalMs);
}

bootstrap().catch((error) => {
  const logger = new Logger('DeploymentWorkerBootstrap');
  logger.error(error instanceof Error ? error.message : 'worker bootstrap failed');
  process.exit(1);
});
