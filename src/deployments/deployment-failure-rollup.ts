import {
  readFailureCategory,
  readFailureOperatorAction,
  readRetryableFailure,
} from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface DeploymentFailureRollup {
  totalFailures: number;
  retryableFailures: number;
  oldestFailureAt: Date | null;
  newestFailureAt: Date | null;
  byCategory: Array<{
    category: string;
    count: number;
  }>;
  byOperatorAction: Array<{
    action: string;
    count: number;
  }>;
  byEnvironment: Array<{
    environment: string;
    count: number;
  }>;
  byNetwork: Array<{
    network: string;
    count: number;
  }>;
  retryableByEnvironment: Array<{
    environment: string;
    count: number;
  }>;
}

export function buildDeploymentFailureRollup(
  deployments: DeploymentRequestEntity[],
): DeploymentFailureRollup {
  const failedDeployments = deployments.filter(
    (deployment) => deployment.status === DeploymentStatus.Failed,
  );

  return {
    totalFailures: failedDeployments.length,
    retryableFailures: failedDeployments.filter(
      (deployment) => readRetryableFailure(deployment) === true,
    ).length,
    oldestFailureAt: readFailureBoundary(failedDeployments, 'oldest'),
    newestFailureAt: readFailureBoundary(failedDeployments, 'newest'),
    byCategory: toSortedBuckets(
      failedDeployments
        .map((deployment) => readFailureCategory(deployment))
        .filter((value): value is string => Boolean(value)),
      'category',
    ),
    byOperatorAction: toSortedBuckets(
      failedDeployments
        .map((deployment) => readFailureOperatorAction(deployment))
        .filter((value): value is string => Boolean(value)),
      'action',
    ),
    byEnvironment: toSortedBuckets(
      failedDeployments.map((deployment) => deployment.environment),
      'environment',
    ),
    byNetwork: toSortedBuckets(
      failedDeployments.map((deployment) => deployment.network),
      'network',
    ),
    retryableByEnvironment: toSortedBuckets(
      failedDeployments
        .filter((deployment) => readRetryableFailure(deployment) === true)
        .map((deployment) => deployment.environment),
      'environment',
    ) as Array<{
      environment: string;
      count: number;
    }>,
  };
}

function readFailureBoundary(
  failedDeployments: DeploymentRequestEntity[],
  direction: 'oldest' | 'newest',
): Date | null {
  if (failedDeployments.length === 0) {
    return null;
  }

  return failedDeployments.reduce<Date | null>((boundary, deployment) => {
    if (!deployment.updatedAt && !deployment.createdAt) {
      return boundary;
    }

    const candidate = deployment.updatedAt || deployment.createdAt;

    if (!boundary) {
      return candidate;
    }

    if (direction === 'oldest') {
      return candidate < boundary ? candidate : boundary;
    }

    return candidate > boundary ? candidate : boundary;
  }, null);
}

function toSortedBuckets(
  values: string[],
  key: 'category' | 'action' | 'environment' | 'network',
): Array<Record<string, string | number>> {
  const counts = values.reduce<Record<string, number>>((memo, value) => {
    memo[value] = (memo[value] || 0) + 1;
    return memo;
  }, {});

  return Object.keys(counts)
    .sort()
    .map((value) => ({
      [key]: value,
      count: counts[value],
    }));
}
