import { readApprovalStatus, readFailureCategory } from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface RequesterActivitySummary {
  requesters: Array<{
    requestedBy: string;
    deploymentCount: number;
    activeDeployments: number;
    failedDeployments: number;
    awaitingApproval: number;
    environments: string[];
    networks: string[];
    failureCategories: string[];
  }>;
}

export function buildRequesterActivitySummary(
  deployments: DeploymentRequestEntity[],
): RequesterActivitySummary {
  const buckets = deployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        activeDeployments: number;
        failedDeployments: number;
        awaitingApproval: number;
        environments: Record<string, boolean>;
        networks: Record<string, boolean>;
        failureCategories: Record<string, boolean>;
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.requestedBy] || {
      deploymentCount: 0,
      activeDeployments: 0,
      failedDeployments: 0,
      awaitingApproval: 0,
      environments: {},
      networks: {},
      failureCategories: {},
    };

    current.deploymentCount += 1;

    if (
      [
        DeploymentStatus.Pending,
        DeploymentStatus.Validating,
        DeploymentStatus.Ready,
        DeploymentStatus.Broadcasting,
        DeploymentStatus.Confirming,
        DeploymentStatus.RollingBack,
      ].includes(deployment.status)
    ) {
      current.activeDeployments += 1;
    }

    if (deployment.status === DeploymentStatus.Failed) {
      current.failedDeployments += 1;
    }

    if (
      deployment.status === DeploymentStatus.Pending &&
      readApprovalStatus(deployment) === 'pending'
    ) {
      current.awaitingApproval += 1;
    }

    current.environments[deployment.environment] = true;
    current.networks[deployment.network] = true;

    const failureCategory = readFailureCategory(deployment);

    if (failureCategory) {
      current.failureCategories[failureCategory] = true;
    }

    memo[deployment.requestedBy] = current;
    return memo;
  }, {});

  return {
    requesters: Object.keys(buckets)
      .sort()
      .map((requestedBy) => ({
        requestedBy,
        deploymentCount: buckets[requestedBy].deploymentCount,
        activeDeployments: buckets[requestedBy].activeDeployments,
        failedDeployments: buckets[requestedBy].failedDeployments,
        awaitingApproval: buckets[requestedBy].awaitingApproval,
        environments: Object.keys(buckets[requestedBy].environments).sort(),
        networks: Object.keys(buckets[requestedBy].networks).sort(),
        failureCategories: Object.keys(buckets[requestedBy].failureCategories).sort(),
      })),
  };
}
