import { readApprovalStatus, readFailureCategory } from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface DeploymentStatusCount {
  status: DeploymentStatus;
  count: number;
}

export interface DeploymentStatusRollup {
  total: number;
  active: number;
  failed: number;
  awaitingApproval: number;
  withRetryableFailures: number;
  statuses: DeploymentStatusCount[];
  failureCategories: Array<{
    category: string;
    count: number;
  }>;
}

export function buildDeploymentStatusRollup(
  deployments: DeploymentRequestEntity[],
): DeploymentStatusRollup {
  const statusCounts = deployments.reduce<Record<DeploymentStatus, number>>(
    (counts, deployment) => {
      counts[deployment.status] = (counts[deployment.status] || 0) + 1;
      return counts;
    },
    {} as Record<DeploymentStatus, number>,
  );
  const failureCategories = deployments.reduce<Record<string, number>>((counts, deployment) => {
    const category = readFailureCategory(deployment);

    if (!category) {
      return counts;
    }

    counts[category] = (counts[category] || 0) + 1;
    return counts;
  }, {});

  return {
    total: deployments.length,
    active: deployments.filter((deployment) =>
      [
        DeploymentStatus.Pending,
        DeploymentStatus.Validating,
        DeploymentStatus.Ready,
        DeploymentStatus.Broadcasting,
        DeploymentStatus.Confirming,
        DeploymentStatus.RollingBack,
      ].includes(deployment.status),
    ).length,
    failed: statusCounts[DeploymentStatus.Failed] || 0,
    awaitingApproval: deployments.filter(
      (deployment) => deployment.status === DeploymentStatus.Pending &&
        readApprovalStatus(deployment) === 'pending',
    ).length,
    withRetryableFailures: deployments.filter(
      (deployment) =>
        deployment.status === DeploymentStatus.Failed &&
        deployment.metadata &&
        deployment.metadata.retryableFailure === true,
    ).length,
    statuses: Object.keys(statusCounts)
      .sort()
      .map((status) => ({
        status: status as DeploymentStatus,
        count: statusCounts[status as DeploymentStatus],
      })),
    failureCategories: Object.keys(failureCategories)
      .sort()
      .map((category) => ({
        category,
        count: failureCategories[category],
      })),
  };
}
