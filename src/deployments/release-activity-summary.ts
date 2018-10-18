import { readApprovalStatus, readFailureCategory } from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface ReleaseActivitySummary {
  totalReleases: number;
  releasesWithFailures: number;
  releasesAwaitingApproval: number;
  releases: Array<{
    releaseId: string;
    deploymentCount: number;
    activeDeployments: number;
    failedDeployments: number;
    awaitingApproval: number;
    failureCategories: string[];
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
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.releaseId] || {
      deploymentCount: 0,
      activeDeployments: 0,
      failedDeployments: 0,
      awaitingApproval: 0,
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

    const failureCategory = readFailureCategory(deployment);

    if (failureCategory) {
      current.failureCategories[failureCategory] = true;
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
    }));

  return {
    totalReleases: releases.length,
    releasesWithFailures: releases.filter((release) => release.failedDeployments > 0).length,
    releasesAwaitingApproval: releases.filter((release) => release.awaitingApproval > 0).length,
    releases,
  };
}
