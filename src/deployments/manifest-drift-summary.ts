import { DeploymentRequestEntity } from './deployment-request.entity';

export interface ManifestDriftSummary {
  trackedReleases: number;
  driftedReleases: number;
  driftedDeployments: number;
  missingManifestVersions: number;
  missingManifestDigests: number;
  byRelease: Array<{
    releaseId: string;
    deploymentCount: number;
    manifestVersionCount: number;
    manifestDigestCount: number;
    missingManifestVersions: number;
    missingManifestDigests: number;
    attentionLevel: string;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    releases: string[];
  }>;
}

export function buildManifestDriftSummary(
  deployments: DeploymentRequestEntity[],
): ManifestDriftSummary {
  const releaseState = deployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        manifestVersions: Record<string, boolean>;
        manifestDigests: Record<string, boolean>;
        missingManifestVersions: number;
        missingManifestDigests: number;
      }
    >
  >((memo, deployment) => {
    const releaseId = deployment.releaseId || 'unknown-release';
    const current = memo[releaseId] || {
      deploymentCount: 0,
      manifestVersions: {},
      manifestDigests: {},
      missingManifestVersions: 0,
      missingManifestDigests: 0,
    };
    const manifestVersion = readMetadataString(deployment, 'manifestVersion');
    const manifestDigest = readMetadataString(deployment, 'manifestDigest');

    current.deploymentCount += 1;

    if (manifestVersion) {
      current.manifestVersions[manifestVersion] = true;
    } else {
      current.missingManifestVersions += 1;
    }

    if (manifestDigest) {
      current.manifestDigests[manifestDigest] = true;
    } else {
      current.missingManifestDigests += 1;
    }

    memo[releaseId] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; releases: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyManifestBucket(deployment);
    const current = memo[bucket] || {
      deploymentCount: 0,
      releases: {},
    };

    current.deploymentCount += 1;
    current.releases[deployment.releaseId || 'unknown-release'] = true;
    memo[bucket] = current;
    return memo;
  }, {});
  const releaseSummaries = Object.keys(releaseState)
    .sort()
    .map((releaseId) => {
      const state = releaseState[releaseId];
      const manifestVersionCount = Object.keys(state.manifestVersions).length;
      const manifestDigestCount = Object.keys(state.manifestDigests).length;

      return {
        releaseId,
        deploymentCount: state.deploymentCount,
        manifestVersionCount,
        manifestDigestCount,
        missingManifestVersions: state.missingManifestVersions,
        missingManifestDigests: state.missingManifestDigests,
        attentionLevel: classifyReleaseAttention({
          manifestVersionCount,
          manifestDigestCount,
          missingManifestVersions: state.missingManifestVersions,
          missingManifestDigests: state.missingManifestDigests,
        }),
      };
    });

  return {
    trackedReleases: releaseSummaries.length,
    driftedReleases: releaseSummaries.filter((release) => {
      return release.manifestVersionCount > 1 || release.manifestDigestCount > 1;
    }).length,
    driftedDeployments: releaseSummaries
      .filter((release) => release.manifestVersionCount > 1 || release.manifestDigestCount > 1)
      .reduce((sum, release) => sum + release.deploymentCount, 0),
    missingManifestVersions: releaseSummaries.reduce(
      (sum, release) => sum + release.missingManifestVersions,
      0,
    ),
    missingManifestDigests: releaseSummaries.reduce(
      (sum, release) => sum + release.missingManifestDigests,
      0,
    ),
    byRelease: releaseSummaries,
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        releases: Object.keys(bucketState[bucket].releases).sort(),
      })),
  };
}

function readMetadataString(
  deployment: DeploymentRequestEntity,
  key: string,
): string | null {
  if (!deployment.metadata || typeof deployment.metadata[key] !== 'string') {
    return null;
  }

  return deployment.metadata[key] as string;
}

function classifyManifestBucket(deployment: DeploymentRequestEntity): string {
  const manifestVersion = readMetadataString(deployment, 'manifestVersion');
  const manifestDigest = readMetadataString(deployment, 'manifestDigest');

  if (!manifestVersion && !manifestDigest) {
    return 'missing-manifest';
  }

  if (!manifestVersion || !manifestDigest) {
    return 'partial-manifest';
  }

  return 'tracked-manifest';
}

function classifyReleaseAttention(state: {
  manifestVersionCount: number;
  manifestDigestCount: number;
  missingManifestVersions: number;
  missingManifestDigests: number;
}): string {
  if (
    state.manifestVersionCount > 1
    || state.manifestDigestCount > 1
    || state.missingManifestVersions > 0
  ) {
    return 'critical';
  }

  if (state.missingManifestDigests > 0) {
    return 'watch';
  }

  return 'steady';
}
