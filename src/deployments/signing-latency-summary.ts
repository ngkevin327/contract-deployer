import { DeploymentRequestEntity } from './deployment-request.entity';

export interface SigningLatencySummary {
  signedDeployments: number;
  delayedSigningDeployments: number;
  unknownSignedAt: number;
  averageSigningMinutes: number;
  attentionSigners: number;
  fastSigningDeployments: number;
  bySigner: Array<{
    signerKeyId: string;
    deploymentCount: number;
    delayedSigningDeployments: number;
    averageSigningMinutes: number;
    unknownSignedAt: number;
    attentionLevel: string;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    signers: string[];
  }>;
}

export function buildSigningLatencySummary(
  deployments: DeploymentRequestEntity[],
): SigningLatencySummary {
  const signedDeployments = deployments.filter((deployment) => Boolean(deployment.signerKeyId));
  const signerState = signedDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        delayedSigningDeployments: number;
        signingMinutes: number[];
        unknownSignedAt: number;
      }
    >
  >((memo, deployment) => {
    const signerKeyId = deployment.signerKeyId as string;
    const current = memo[signerKeyId] || {
      deploymentCount: 0,
      delayedSigningDeployments: 0,
      signingMinutes: [],
      unknownSignedAt: 0,
    };
    const signingMinutes = readSigningMinutes(deployment);

    current.deploymentCount += 1;

    if (signingMinutes !== null) {
      current.signingMinutes.push(signingMinutes);
    }

    if (signingMinutes !== null && signingMinutes >= 10) {
      current.delayedSigningDeployments += 1;
    }

    if (signingMinutes === null) {
      current.unknownSignedAt += 1;
    }

    memo[signerKeyId] = current;
    return memo;
  }, {});
  const bucketState = signedDeployments.reduce<
    Record<string, { deploymentCount: number; signers: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifySigningBucket(deployment);
    const current = memo[bucket] || {
      deploymentCount: 0,
      signers: {},
    };

    current.deploymentCount += 1;
    current.signers[deployment.signerKeyId as string] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    signedDeployments: signedDeployments.length,
    delayedSigningDeployments: signedDeployments.filter((deployment) => {
      const minutes = readSigningMinutes(deployment);
      return minutes !== null && minutes >= 10;
    }).length,
    unknownSignedAt: signedDeployments.filter((deployment) => readSigningMinutes(deployment) === null).length,
    fastSigningDeployments: signedDeployments.filter((deployment) => {
      const minutes = readSigningMinutes(deployment);
      return minutes !== null && minutes < 3;
    }).length,
    averageSigningMinutes: average(
      signedDeployments
        .map((deployment) => readSigningMinutes(deployment))
        .filter((value) => value !== null) as number[],
    ),
    attentionSigners: Object.keys(signerState).filter((signerKeyId) => {
      return classifySignerAttention(signerState[signerKeyId]) !== 'steady';
    }).length,
    bySigner: Object.keys(signerState)
      .sort()
      .map((signerKeyId) => {
        const state = signerState[signerKeyId];

        return {
          signerKeyId,
          deploymentCount: state.deploymentCount,
          delayedSigningDeployments: state.delayedSigningDeployments,
          averageSigningMinutes: average(state.signingMinutes),
          unknownSignedAt: state.unknownSignedAt,
          attentionLevel: classifySignerAttention(state),
        };
      }),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        signers: Object.keys(bucketState[bucket].signers).sort(),
      })),
  };
}

function readSigningMinutes(deployment: DeploymentRequestEntity): number | null {
  if (!deployment.createdAt || !deployment.metadata || typeof deployment.metadata.signedAt !== 'string') {
    return null;
  }

  const signedAt = new Date(deployment.metadata.signedAt as string);

  if (Number.isNaN(signedAt.getTime())) {
    return null;
  }

  const duration = signedAt.getTime() - deployment.createdAt.getTime();

  if (duration <= 0) {
    return 0;
  }

  return Math.round(duration / 60000);
}

function classifySigningBucket(deployment: DeploymentRequestEntity): string {
  const signingMinutes = readSigningMinutes(deployment);

  if (signingMinutes === null) {
    return 'unknown';
  }

  if (signingMinutes >= 10) {
    return 'delayed';
  }

  if (signingMinutes >= 3) {
    return 'steady';
  }

  return 'fast';
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function classifySignerAttention(state: {
  deploymentCount: number;
  delayedSigningDeployments: number;
  signingMinutes: number[];
  unknownSignedAt: number;
}): string {
  if (state.unknownSignedAt > 0 || state.delayedSigningDeployments >= 2) {
    return 'critical';
  }

  if (state.delayedSigningDeployments > 0) {
    return 'watch';
  }

  return 'steady';
}
