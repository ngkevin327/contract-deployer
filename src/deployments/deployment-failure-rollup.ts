import {
  readFailureCategory,
  readFailureOperatorAction,
  readRetryableFailure,
} from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface DeploymentFailureRollup {
  totalFailures: number;
  retryableFailures: number;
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
  };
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
