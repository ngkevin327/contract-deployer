import { readApprovalStatus, readFailureCategory } from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface ReleaseActivitySummary {
  totalReleases: number;
  releasesWithFailures: number;
  releasesAwaitingApproval: number;
  releasesActiveOnMultipleNetworks: number;
  releases: Array<{
    releaseId: string;
    deploymentCount: number;
    activeDeployments: number;
    failedDeployments: number;
    awaitingApproval: number;
    failureCategories: string[];
    networks: string[];
    environments: string[];
    mostRecentUpdateAt: Date | null;
  }>;
}

export function buildReleaseActivitySummary(
  deployments: DeploymentRequestEntity[],
): ReleaseActivitySummary {
  const releaseBuckets = deployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        activeDeployments: number;
        failedDeployments: number;
        awaitingApproval: number;
        failureCategories: Record<string, boolean>;
        networks: Record<string, boolean>;
        environments: Record<string, boolean>;
        mostRecentUpdateAt: Date | null;
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.releaseId] || {
      deploymentCount: 0,
      activeDeployments: 0,
      failedDeployments: 0,
      awaitingApproval: 0,
      failureCategories: {},
      networks: {},
      environments: {},
      mostRecentUpdateAt: null,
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

    const failureCategory = readFailureCategory(deployment);

    if (failureCategory) {
      current.failureCategories[failureCategory] = true;
    }

    current.networks[deployment.network] = true;
    current.environments[deployment.environment] = true;

    const candidateTimestamp = deployment.updatedAt || deployment.createdAt || null;

    if (candidateTimestamp && (!current.mostRecentUpdateAt || candidateTimestamp > current.mostRecentUpdateAt)) {
      current.mostRecentUpdateAt = candidateTimestamp;
    }

    memo[deployment.releaseId] = current;
    return memo;
  }, {});

  const releases = Object.keys(releaseBuckets)
    .sort()
    .map((releaseId) => ({
      releaseId,
      deploymentCount: releaseBuckets[releaseId].deploymentCount,
      activeDeployments: releaseBuckets[releaseId].activeDeployments,
      failedDeployments: releaseBuckets[releaseId].failedDeployments,
      awaitingApproval: releaseBuckets[releaseId].awaitingApproval,
      failureCategories: Object.keys(releaseBuckets[releaseId].failureCategories).sort(),
      networks: Object.keys(releaseBuckets[releaseId].networks).sort(),
      environments: Object.keys(releaseBuckets[releaseId].environments).sort(),
      mostRecentUpdateAt: releaseBuckets[releaseId].mostRecentUpdateAt,
    }));

  return {
    totalReleases: releases.length,
    releasesWithFailures: releases.filter((release) => release.failedDeployments > 0).length,
    releasesAwaitingApproval: releases.filter((release) => release.awaitingApproval > 0).length,
    releasesActiveOnMultipleNetworks: releases.filter((release) => release.networks.length > 1).length,
    releases,
  };
}
