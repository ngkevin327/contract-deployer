import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { readFailureCategory, readRetryableFailure } from './deployment-metadata';

export interface RetryExhaustionSummary {
  failedDeployments: number;
  retryableFailures: number;
  exhaustedFailures: number;
  nearLimitFailures: number;
  policyBlockedFailures: number;
  averageAttemptCount: number;
  byFailureCategory: Array<{
    category: string;
    deploymentCount: number;
    exhaustedFailures: number;
    nearLimitFailures: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    statuses: string[];
  }>;
}

export function buildRetryExhaustionSummary(
  deployments: DeploymentRequestEntity[],
  maxAttempts = 4,
): RetryExhaustionSummary {
  const failedDeployments = deployments.filter((deployment) => deployment.status === DeploymentStatus.Failed);
  const categoryState = failedDeployments.reduce<
    Record<string, { deploymentCount: number; exhaustedFailures: number; nearLimitFailures: number }>
  >((memo, deployment) => {
    const category = readFailureCategory(deployment) || 'unknown';
    const current = memo[category] || {
      deploymentCount: 0,
      exhaustedFailures: 0,
      nearLimitFailures: 0,
    };

    current.deploymentCount += 1;

    if (isExhaustedFailure(deployment, maxAttempts)) {
      current.exhaustedFailures += 1;
    }

    if (isNearLimitFailure(deployment, maxAttempts)) {
      current.nearLimitFailures += 1;
    }

    memo[category] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; statuses: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyRetryBucket(deployment, maxAttempts);
    const current = memo[bucket] || {
      deploymentCount: 0,
      statuses: {},
    };

    current.deploymentCount += 1;
    current.statuses[deployment.status] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    failedDeployments: failedDeployments.length,
    retryableFailures: failedDeployments.filter((deployment) => readRetryableFailure(deployment)).length,
    exhaustedFailures: failedDeployments.filter((deployment) => isExhaustedFailure(deployment, maxAttempts)).length,
    nearLimitFailures: failedDeployments.filter((deployment) => isNearLimitFailure(deployment, maxAttempts)).length,
    policyBlockedFailures: failedDeployments.filter((deployment) => readRetryableFailure(deployment) === false).length,
    averageAttemptCount: average(failedDeployments.map((deployment) => deployment.attemptCount || 0)),
    byFailureCategory: Object.keys(categoryState)
      .sort()
      .map((category) => ({
        category,
        deploymentCount: categoryState[category].deploymentCount,
        exhaustedFailures: categoryState[category].exhaustedFailures,
        nearLimitFailures: categoryState[category].nearLimitFailures,
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        statuses: Object.keys(bucketState[bucket].statuses).sort(),
      })),
  };
}

function classifyRetryBucket(deployment: DeploymentRequestEntity, maxAttempts: number): string {
  if (deployment.status !== DeploymentStatus.Failed) {
    return 'active';
  }

  if (!readRetryableFailure(deployment)) {
    return 'policy-blocked';
  }

  if (isExhaustedFailure(deployment, maxAttempts)) {
    return 'exhausted';
  }

  return 'recoverable';
}

function isExhaustedFailure(deployment: DeploymentRequestEntity, maxAttempts: number): boolean {
  return Boolean(readRetryableFailure(deployment) && deployment.attemptCount >= maxAttempts);
}

function isNearLimitFailure(deployment: DeploymentRequestEntity, maxAttempts: number): boolean {
  return Boolean(
    readRetryableFailure(deployment)
      && deployment.attemptCount === maxAttempts - 1,
  );
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}
