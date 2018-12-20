import { DeploymentRequestEntity } from './deployment-request.entity';

export interface ValidationDriftSummary {
  trackedReleases: number;
  driftedReleases: number;
  driftedDeployments: number;
  missingValidationResults: number;
  productionDriftedDeployments: number;
  byRelease: Array<{
    releaseId: string;
    deploymentCount: number;
    environments: string[];
    validationResults: string[];
    validationModes: string[];
    missingValidationResults: number;
    attentionLevel: string;
  }>;
  byEnvironment: Array<{
    environment: string;
    deploymentCount: number;
    driftedDeployments: number;
    missingValidationResults: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    releases: string[];
  }>;
}

export function buildValidationDriftSummary(
  deployments: DeploymentRequestEntity[],
): ValidationDriftSummary {
  const releaseState = deployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        environments: Record<string, boolean>;
        validationResults: Record<string, boolean>;
        validationModes: Record<string, boolean>;
        missingValidationResults: number;
      }
    >
  >((memo, deployment) => {
    const releaseId = deployment.releaseId || 'unknown-release';
    const current = memo[releaseId] || {
      deploymentCount: 0,
      environments: {},
      validationResults: {},
      validationModes: {},
      missingValidationResults: 0,
    };
    const validationResult = readMetadataString(deployment, 'validationResult');
    const validationMode = readMetadataString(deployment, 'validationMode');

    current.deploymentCount += 1;
    current.environments[deployment.environment || 'unknown'] = true;

    if (validationResult) {
      current.validationResults[validationResult] = true;
    } else {
      current.missingValidationResults += 1;
    }

    if (validationMode) {
      current.validationModes[validationMode] = true;
    }

    memo[releaseId] = current;
    return memo;
  }, {});
  const environmentState = deployments.reduce<
    Record<string, { deploymentCount: number; driftedDeployments: number; missingValidationResults: number }>
  >((memo, deployment) => {
    const environment = deployment.environment || 'unknown';
    const current = memo[environment] || {
      deploymentCount: 0,
      driftedDeployments: 0,
      missingValidationResults: 0,
    };

    current.deploymentCount += 1;

    if (!readMetadataString(deployment, 'validationResult')) {
      current.missingValidationResults += 1;
    }

    memo[environment] = current;
    return memo;
  }, {});
  const releaseRows = Object.keys(releaseState)
    .sort()
    .map((releaseId) => {
      const state = releaseState[releaseId];
      const validationResults = Object.keys(state.validationResults).sort();
      const validationModes = Object.keys(state.validationModes).sort();

      return {
        releaseId,
        deploymentCount: state.deploymentCount,
        environments: Object.keys(state.environments).sort(),
        validationResults,
        validationModes,
        missingValidationResults: state.missingValidationResults,
        attentionLevel: classifyAttentionLevel(
          validationResults.length,
          validationModes.length,
          state.missingValidationResults,
        ),
      };
    });
  const driftedReleaseIds = releaseRows
    .filter((release) => release.attentionLevel === 'critical')
    .reduce<Record<string, boolean>>((memo, release) => {
      memo[release.releaseId] = true;
      return memo;
    }, {});

  deployments.forEach((deployment) => {
    const releaseId = deployment.releaseId || 'unknown-release';

    if (!driftedReleaseIds[releaseId]) {
      return;
    }

    const environment = deployment.environment || 'unknown';
    environmentState[environment].driftedDeployments += 1;
  });
  const bucketState = releaseRows.reduce<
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
    trackedReleases: releaseRows.length,
    driftedReleases: releaseRows.filter((release) => release.attentionLevel === 'critical').length,
    driftedDeployments: releaseRows
      .filter((release) => release.attentionLevel === 'critical')
      .reduce((sum, release) => sum + release.deploymentCount, 0),
    missingValidationResults: releaseRows.reduce(
      (sum, release) => sum + release.missingValidationResults,
      0,
    ),
    productionDriftedDeployments: deployments.filter(
      (deployment) =>
        deployment.environment === 'production' &&
        driftedReleaseIds[deployment.releaseId || 'unknown-release'],
    ).length,
    byRelease: releaseRows,
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => ({
        environment,
        deploymentCount: environmentState[environment].deploymentCount,
        driftedDeployments: environmentState[environment].driftedDeployments,
        missingValidationResults: environmentState[environment].missingValidationResults,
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
  validationResultCount: number,
  validationModeCount: number,
  missingValidationResults: number,
): string {
  if (validationResultCount > 1 || validationModeCount > 1) {
    return 'critical';
  }

  if (missingValidationResults > 0) {
    return 'watch';
  }

  return 'steady';
}

function readMetadataString(deployment: DeploymentRequestEntity, key: string): string | null {
  if (!deployment.metadata || typeof deployment.metadata[key] !== 'string') {
    return null;
  }

  return deployment.metadata[key] as string;
}
