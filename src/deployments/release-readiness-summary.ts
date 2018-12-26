import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface ReleaseReadinessSummary {
  trackedReleases: number;
  readyReleases: number;
  blockedReleases: number;
  releasesAwaitingApproval: number;
  productionBlockedReleases: number;
  byRelease: Array<{
    releaseId: string;
    deploymentCount: number;
    readyDeployments: number;
    failedDeployments: number;
    pendingApprovals: number;
    environments: string[];
    attentionLevel: string;
  }>;
  byEnvironment: Array<{
    environment: string;
    deploymentCount: number;
    blockedReleases: number;
    releasesAwaitingApproval: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    releases: string[];
  }>;
}

export function buildReleaseReadinessSummary(
  deployments: DeploymentRequestEntity[],
): ReleaseReadinessSummary {
  const releaseState = deployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        readyDeployments: number;
        failedDeployments: number;
        pendingApprovals: number;
        environments: Record<string, boolean>;
      }
    >
  >((memo, deployment) => {
    const releaseId = deployment.releaseId || 'unknown-release';
    const current = memo[releaseId] || {
      deploymentCount: 0,
      readyDeployments: 0,
      failedDeployments: 0,
      pendingApprovals: 0,
      environments: {},
    };

    current.deploymentCount += 1;
    current.environments[deployment.environment || 'unknown'] = true;

    if (deployment.status === DeploymentStatus.Ready || deployment.status === DeploymentStatus.Succeeded) {
      current.readyDeployments += 1;
    }

    if (deployment.status === DeploymentStatus.Failed) {
      current.failedDeployments += 1;
    }

    if (readApprovalStatus(deployment) === 'pending') {
      current.pendingApprovals += 1;
    }

    memo[releaseId] = current;
    return memo;
  }, {});
  const releases = Object.keys(releaseState)
    .sort()
    .map((releaseId) => {
      const state = releaseState[releaseId];

      return {
        releaseId,
        deploymentCount: state.deploymentCount,
        readyDeployments: state.readyDeployments,
        failedDeployments: state.failedDeployments,
        pendingApprovals: state.pendingApprovals,
        environments: Object.keys(state.environments).sort(),
        attentionLevel: classifyAttentionLevel(
          state.failedDeployments,
          state.pendingApprovals,
          state.readyDeployments,
        ),
      };
    });
  const environmentState = releases.reduce<
    Record<string, { deploymentCount: number; blockedReleases: number; releasesAwaitingApproval: number }>
  >((memo, release) => {
    release.environments.forEach((environment) => {
      const current = memo[environment] || {
        deploymentCount: 0,
        blockedReleases: 0,
        releasesAwaitingApproval: 0,
      };

      current.deploymentCount += release.deploymentCount;

      if (release.attentionLevel === 'blocked') {
        current.blockedReleases += 1;
      }

      if (release.pendingApprovals > 0) {
        current.releasesAwaitingApproval += 1;
      }

      memo[environment] = current;
    });

    return memo;
  }, {});
  const bucketState = releases.reduce<
    Record<string, { deploymentCount: number; releases: Record<string, boolean> }>
  >((memo, release) => {
    const current = memo[release.attentionLevel] || {
      deploymentCount: 0,
      releases: {},
    };

    current.deploymentCount += release.deploymentCount;
    current.releases[release.releaseId] = true;
    memo[release.attentionLevel] = current;
    return memo;
  }, {});

  return {
    trackedReleases: releases.length,
    readyReleases: releases.filter((release) => release.attentionLevel === 'ready').length,
    blockedReleases: releases.filter((release) => release.attentionLevel === 'blocked').length,
    releasesAwaitingApproval: releases.filter((release) => release.pendingApprovals > 0).length,
    productionBlockedReleases: releases.filter(
      (release) =>
        release.attentionLevel === 'blocked' &&
        release.environments.indexOf('production') >= 0,
    ).length,
    byRelease: releases,
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => ({
        environment,
        deploymentCount: environmentState[environment].deploymentCount,
        blockedReleases: environmentState[environment].blockedReleases,
        releasesAwaitingApproval: environmentState[environment].releasesAwaitingApproval,
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        releases: Object.keys(bucketState[bucket].releases).sort(),
      })),
  };
}

function classifyAttentionLevel(
  failedDeployments: number,
  pendingApprovals: number,
  readyDeployments: number,
): string {
  if (failedDeployments > 0) {
    return 'blocked';
  }

  if (pendingApprovals > 0) {
    return 'waiting-approval';
  }

  if (readyDeployments > 0) {
    return 'ready';
  }

  return 'watch';
}

function readApprovalStatus(deployment: DeploymentRequestEntity): string | null {
  if (!deployment.metadata || typeof deployment.metadata.approvalStatus !== 'string') {
    return null;
  }

  return deployment.metadata.approvalStatus as string;
}
