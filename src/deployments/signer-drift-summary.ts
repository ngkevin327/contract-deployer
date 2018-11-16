import { DeploymentRequestEntity } from './deployment-request.entity';
import { readDigestFingerprint, readMetadataString } from './deployment-metadata';

export interface SignerDriftSummary {
  totalSignedDeployments: number;
  signerKeyCount: number;
  digestMismatches: number;
  missingSigningIntent: number;
  missingAlgorithm: number;
  bySigner: Array<{
    signerKeyId: string;
    deploymentCount: number;
    digestCount: number;
    missingSigningIntent: number;
    algorithms: string[];
  }>;
  byAlgorithm: Array<{
    algorithm: string;
    deploymentCount: number;
    signerKeys: string[];
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    environments: string[];
  }>;
}

export function buildSignerDriftSummary(
  deployments: DeploymentRequestEntity[],
): SignerDriftSummary {
  const signedDeployments = deployments.filter((deployment) => Boolean(deployment.signerKeyId));
  const signerState = signedDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        digests: Record<string, boolean>;
        missingSigningIntent: number;
        algorithms: Record<string, boolean>;
      }
    >
  >((memo, deployment) => {
    const signerKeyId = deployment.signerKeyId || 'unknown';
    const current = memo[signerKeyId] || {
      deploymentCount: 0,
      digests: {},
      missingSigningIntent: 0,
      algorithms: {},
    };
    const digest = readDigestFingerprint(deployment);
    const algorithm = readSigningAlgorithm(deployment);

    current.deploymentCount += 1;

    if (digest) {
      current.digests[digest] = true;
    }

    if (!readSigningIntent(deployment)) {
      current.missingSigningIntent += 1;
    }

    if (algorithm) {
      current.algorithms[algorithm] = true;
    }

    memo[signerKeyId] = current;
    return memo;
  }, {});
  const algorithmState = signedDeployments.reduce<
    Record<string, { deploymentCount: number; signerKeys: Record<string, boolean> }>
  >((memo, deployment) => {
    const algorithm = readSigningAlgorithm(deployment) || 'unknown';
    const current = memo[algorithm] || {
      deploymentCount: 0,
      signerKeys: {},
    };

    current.deploymentCount += 1;
    current.signerKeys[deployment.signerKeyId || 'unknown'] = true;
    memo[algorithm] = current;
    return memo;
  }, {});
  const bucketState = signedDeployments.reduce<
    Record<string, { deploymentCount: number; environments: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifySignerBucket(deployment);
    const current = memo[bucket] || {
      deploymentCount: 0,
      environments: {},
    };

    current.deploymentCount += 1;
    current.environments[deployment.environment] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    totalSignedDeployments: signedDeployments.length,
    signerKeyCount: Object.keys(signerState).length,
    digestMismatches: Object.keys(signerState).filter((signerKeyId) => {
      return Object.keys(signerState[signerKeyId].digests).length > 1;
    }).length,
    missingSigningIntent: signedDeployments.filter((deployment) => !readSigningIntent(deployment)).length,
    missingAlgorithm: signedDeployments.filter((deployment) => !readSigningAlgorithm(deployment)).length,
    bySigner: Object.keys(signerState)
      .sort()
      .map((signerKeyId) => ({
        signerKeyId,
        deploymentCount: signerState[signerKeyId].deploymentCount,
        digestCount: Object.keys(signerState[signerKeyId].digests).length,
        missingSigningIntent: signerState[signerKeyId].missingSigningIntent,
        algorithms: Object.keys(signerState[signerKeyId].algorithms).sort(),
      })),
    byAlgorithm: Object.keys(algorithmState)
      .sort()
      .map((algorithm) => ({
        algorithm,
        deploymentCount: algorithmState[algorithm].deploymentCount,
        signerKeys: Object.keys(algorithmState[algorithm].signerKeys).sort(),
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        environments: Object.keys(bucketState[bucket].environments).sort(),
      })),
  };
}

function classifySignerBucket(deployment: DeploymentRequestEntity): string {
  if (!readSigningIntent(deployment)) {
    return 'missing-intent';
  }

  if (!readSigningAlgorithm(deployment)) {
    return 'missing-algorithm';
  }

  if (!readDigestFingerprint(deployment)) {
    return 'missing-digest';
  }

  return 'healthy';
}

function readSigningIntent(deployment: DeploymentRequestEntity): string | null {
  return readMetadataString(deployment, 'signingIntent');
}

function readSigningAlgorithm(deployment: DeploymentRequestEntity): string | null {
  return readMetadataString(deployment, 'signerAlgorithm');
}
