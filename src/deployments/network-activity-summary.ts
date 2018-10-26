import { readApprovalStatus, readFailureCategory } from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface NetworkActivitySummary {
  networks: Array<{
    network: string;
    deploymentCount: number;
    activeDeployments: number;
    failedDeployments: number;
    awaitingApproval: number;
    environments: string[];
    releases: string[];
    failureCategories: string[];
  }>;
}

export function buildNetworkActivitySummary(
  deployments: DeploymentRequestEntity[],
): NetworkActivitySummary {
  const buckets = deployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        activeDeployments: number;
        failedDeployments: number;
        awaitingApproval: number;
        environments: Record<string, boolean>;
        releases: Record<string, boolean>;
        failureCategories: Record<string, boolean>;
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.network] || {
      deploymentCount: 0,
      activeDeployments: 0,
      failedDeployments: 0,
      awaitingApproval: 0,
      environments: {},
      releases: {},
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
    current.releases[deployment.releaseId] = true;

    const failureCategory = readFailureCategory(deployment);

    if (failureCategory) {
      current.failureCategories[failureCategory] = true;
    }

    memo[deployment.network] = current;
    return memo;
  }, {});

  return {
    networks: Object.keys(buckets)
      .sort()
      .map((network) => ({
        network,
        deploymentCount: buckets[network].deploymentCount,
        activeDeployments: buckets[network].activeDeployments,
        failedDeployments: buckets[network].failedDeployments,
        awaitingApproval: buckets[network].awaitingApproval,
        environments: Object.keys(buckets[network].environments).sort(),
        releases: Object.keys(buckets[network].releases).sort(),
        failureCategories: Object.keys(buckets[network].failureCategories).sort(),
      })),
  };
}
