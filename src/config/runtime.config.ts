import { registerAs } from '@nestjs/config';

export default registerAs('runtime', () => ({
  port: process.env.PORT ? Number(process.env.PORT) : 3000,
  workerConcurrency: process.env.WORKER_CONCURRENCY ? Number(process.env.WORKER_CONCURRENCY) : 5,
  workerRetryLimit: process.env.WORKER_RETRY_LIMIT ? Number(process.env.WORKER_RETRY_LIMIT) : 3,
  workerRetryDelayMs: process.env.WORKER_RETRY_DELAY_MS ? Number(process.env.WORKER_RETRY_DELAY_MS) : 2500,
  maxAttempts: process.env.MAX_DEPLOYMENT_ATTEMPTS ? Number(process.env.MAX_DEPLOYMENT_ATTEMPTS) : 4,
  retryBaseDelayMs: process.env.RETRY_BASE_DELAY_MS ? Number(process.env.RETRY_BASE_DELAY_MS) : 15000,
  rollbackTimeoutMs: process.env.ROLLBACK_TIMEOUT_MS ? Number(process.env.ROLLBACK_TIMEOUT_MS) : 120000,
  staleValidationThresholdMs: process.env.STALE_VALIDATION_THRESHOLD_MS ? Number(process.env.STALE_VALIDATION_THRESHOLD_MS) : 60000,
  staleReadyThresholdMs: process.env.STALE_READY_THRESHOLD_MS ? Number(process.env.STALE_READY_THRESHOLD_MS) : 90000,
  staleBroadcastThresholdMs: process.env.STALE_BROADCAST_THRESHOLD_MS ? Number(process.env.STALE_BROADCAST_THRESHOLD_MS) : 180000,
}));
