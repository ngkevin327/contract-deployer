import { readApprovalStatus, readFailureCategory } from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface EnvironmentActivitySummary {
  environments: Array<{
    environment: string;
    deploymentCount: number;
    activeDeployments: number;
    failedDeployments: number;
    awaitingApproval: number;
    releases: string[];
    networks: string[];
    failureCategories: string[];
  }>;
}

export function buildEnvironmentActivitySummary(
  deployments: DeploymentRequestEntity[],
): EnvironmentActivitySummary {
  const buckets = deployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        activeDeployments: number;
        failedDeployments: number;
        awaitingApproval: number;
        releases: Record<string, boolean>;
        networks: Record<string, boolean>;
        failureCategories: Record<string, boolean>;
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.environment] || {
      deploymentCount: 0,
      activeDeployments: 0,
      failedDeployments: 0,
      awaitingApproval: 0,
      releases: {},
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

    current.releases[deployment.releaseId] = true;
    current.networks[deployment.network] = true;

    const failureCategory = readFailureCategory(deployment);

    if (failureCategory) {
      current.failureCategories[failureCategory] = true;
    }

    memo[deployment.environment] = current;
    return memo;
  }, {});

  return {
    environments: Object.keys(buckets)
      .sort()
      .map((environment) => ({
        environment,
        deploymentCount: buckets[environment].deploymentCount,
        activeDeployments: buckets[environment].activeDeployments,
        failedDeployments: buckets[environment].failedDeployments,
        awaitingApproval: buckets[environment].awaitingApproval,
        releases: Object.keys(buckets[environment].releases).sort(),
        networks: Object.keys(buckets[environment].networks).sort(),
        failureCategories: Object.keys(buckets[environment].failureCategories).sort(),
      })),
  };
}
