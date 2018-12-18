import { DeploymentRequestEntity } from './deployment-request.entity';

export interface ReleaseCadenceSummary {
  trackedReleases: number;
  multiEnvironmentReleases: number;
  averageDeploymentsPerRelease: number;
  burstReleases: number;
  productionHeavyReleases: number;
  byRelease: Array<{
    releaseId: string;
    deploymentCount: number;
    environments: string[];
    firstCreatedAt: Date | null;
    lastCreatedAt: Date | null;
    spreadMinutes: number;
    productionDeployments: number;
    attentionLevel: string;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    releases: string[];
  }>;
}

export function buildReleaseCadenceSummary(
  deployments: DeploymentRequestEntity[],
): ReleaseCadenceSummary {
  const releaseState = deployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        environments: Record<string, boolean>;
        createdAt: Date[];
        productionDeployments: number;
      }
    >
  >((memo, deployment) => {
    const releaseId = deployment.releaseId || 'unknown-release';
    const current = memo[releaseId] || {
      deploymentCount: 0,
      environments: {},
      createdAt: [],
      productionDeployments: 0,
    };

    current.deploymentCount += 1;
    current.environments[deployment.environment || 'unknown'] = true;
    current.createdAt.push(deployment.createdAt);

    if (deployment.environment === 'production') {
      current.productionDeployments += 1;
    }

    memo[releaseId] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; releases: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = deployment.environment === 'production' ? 'production-active' : 'non-production';
    const current = memo[bucket] || {
      deploymentCount: 0,
      releases: {},
    };

    current.deploymentCount += 1;
    current.releases[deployment.releaseId || 'unknown-release'] = true;
    memo[bucket] = current;
    return memo;
  }, {});
  const releases = Object.keys(releaseState)
    .sort()
    .map((releaseId) => {
      const state = releaseState[releaseId];
      const ordered = [...state.createdAt].sort((left, right) => left.getTime() - right.getTime());
      const spreadMinutes = readSpreadMinutes(ordered);

      return {
        releaseId,
        deploymentCount: state.deploymentCount,
        environments: Object.keys(state.environments).sort(),
        firstCreatedAt: ordered[0] || null,
        lastCreatedAt: ordered[ordered.length - 1] || null,
        spreadMinutes,
        productionDeployments: state.productionDeployments,
        attentionLevel: classifyReleaseCadence(
          state.deploymentCount,
          Object.keys(state.environments).length,
          spreadMinutes,
          state.productionDeployments,
        ),
      };
    });

  return {
    trackedReleases: releases.length,
    multiEnvironmentReleases: releases.filter((release) => release.environments.length > 1).length,
    averageDeploymentsPerRelease: average(releases.map((release) => release.deploymentCount)),
    burstReleases: releases.filter((release) => release.deploymentCount >= 3 && release.spreadMinutes <= 15).length,
    productionHeavyReleases: releases.filter((release) => release.productionDeployments >= 2).length,
    byRelease: releases,
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        releases: Object.keys(bucketState[bucket].releases).sort(),
      })),
  };
}

function readSpreadMinutes(createdAt: Date[]): number {
  if (createdAt.length < 2) {
    return 0;
  }

  return Math.round((createdAt[createdAt.length - 1].getTime() - createdAt[0].getTime()) / 60000);
}

function classifyReleaseCadence(
  deploymentCount: number,
  environmentCount: number,
  spreadMinutes: number,
  productionDeployments: number,
): string {
  if (deploymentCount >= 3 && spreadMinutes <= 15) {
    return 'burst';
  }

  if (productionDeployments >= 2) {
    return 'production-heavy';
  }

  if (environmentCount > 1) {
    return 'shared';
  }

  return 'steady';
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}
