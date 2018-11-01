import {
  readFailureCategory,
  readMetadataNumber,
  readRetryableFailure,
} from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface RetryPressureSummary {
  totalFailedDeployments: number;
  retryableFailures: number;
  exhaustedFailures: number;
  activeRetries: number;
  averageAttempts: number;
  byFailureCategory: Array<{
    failureCategory: string;
    deploymentCount: number;
    retryableFailures: number;
    exhaustedFailures: number;
    averageAttempts: number;
  }>;
  attemptBuckets: Array<{
    bucket: string;
    deploymentCount: number;
    retryableFailures: number;
    activeRetries: number;
  }>;
}

export function buildRetryPressureSummary(
  deployments: DeploymentRequestEntity[],
): RetryPressureSummary {
  const failedDeployments = deployments.filter((deployment) => deployment.status === DeploymentStatus.Failed);
  const activeRetryDeployments = deployments.filter((deployment) => isActiveRetryDeployment(deployment));
  const categoryState = failedDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        retryableFailures: number;
        exhaustedFailures: number;
        attempts: number[];
      }
    >
  >((memo, deployment) => {
    const failureCategory = readFailureCategory(deployment) || 'unknown';
    const current = memo[failureCategory] || {
      deploymentCount: 0,
      retryableFailures: 0,
      exhaustedFailures: 0,
      attempts: [],
    };

    current.deploymentCount += 1;
    current.attempts.push(deployment.attemptCount || 0);

    if (readRetryableFailure(deployment)) {
      current.retryableFailures += 1;
    }

    if ((deployment.attemptCount || 0) >= 4) {
      current.exhaustedFailures += 1;
    }

    memo[failureCategory] = current;
    return memo;
  }, {});
  const attemptBuckets = failedDeployments.reduce<
    Record<string, { deploymentCount: number; retryableFailures: number; activeRetries: number }>
  >((memo, deployment) => {
    const bucket = classifyAttemptBucket(deployment.attemptCount || 0);
    const current = memo[bucket] || {
      deploymentCount: 0,
      retryableFailures: 0,
      activeRetries: 0,
    };

    current.deploymentCount += 1;

    if (readRetryableFailure(deployment)) {
      current.retryableFailures += 1;
    }

    memo[bucket] = current;
    return memo;
  }, {});
  activeRetryDeployments.forEach((deployment) => {
    const retryAttempt = readRetryMetadataAttempt(deployment);
    const bucket = classifyAttemptBucket(retryAttempt);
    const current = attemptBuckets[bucket] || {
      deploymentCount: 0,
      retryableFailures: 0,
      activeRetries: 0,
    };

    current.activeRetries += 1;
    attemptBuckets[bucket] = current;
  });

  return {
    totalFailedDeployments: failedDeployments.length,
    retryableFailures: failedDeployments.filter((deployment) => readRetryableFailure(deployment)).length,
    exhaustedFailures: failedDeployments.filter((deployment) => (deployment.attemptCount || 0) >= 4).length,
    activeRetries: activeRetryDeployments.length,
    averageAttempts: average(failedDeployments.map((deployment) => deployment.attemptCount || 0)),
    byFailureCategory: Object.keys(categoryState)
      .sort()
      .map((failureCategory) => ({
        failureCategory,
        deploymentCount: categoryState[failureCategory].deploymentCount,
        retryableFailures: categoryState[failureCategory].retryableFailures,
        exhaustedFailures: categoryState[failureCategory].exhaustedFailures,
        averageAttempts: average(categoryState[failureCategory].attempts),
      })),
    attemptBuckets: Object.keys(attemptBuckets)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: attemptBuckets[bucket].deploymentCount,
        retryableFailures: attemptBuckets[bucket].retryableFailures,
        activeRetries: attemptBuckets[bucket].activeRetries,
      })),
  };
}

function isActiveRetryDeployment(deployment: DeploymentRequestEntity): boolean {
  return Boolean(
    readRetryMetadataAttempt(deployment) > 0 &&
      [
        DeploymentStatus.Pending,
        DeploymentStatus.Validating,
        DeploymentStatus.Ready,
        DeploymentStatus.Broadcasting,
        DeploymentStatus.Confirming,
      ].includes(deployment.status),
  );
}

function readRetryMetadataAttempt(deployment: DeploymentRequestEntity): number {
  return readMetadataNumber(deployment, 'retryAttempt') || 0;
}

function classifyAttemptBucket(attemptCount: number): string {
  if (attemptCount <= 1) {
    return 'early';
  }

  if (attemptCount <= 3) {
    return 'aging';
  }

  return 'exhausted';
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}
