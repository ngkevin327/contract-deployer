import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { readConfirmationStartedAt, readPhase } from './deployment-metadata';

export interface FinalityLagSummary {
  confirmingDeployments: number;
  delayedConfirmations: number;
  laggingConfirmations: number;
  averageConfirmationMinutes: number;
  stalePhaseRows: number;
  unknownConfirmationStarts: number;
  attentionNetworks: number;
  byNetwork: Array<{
    network: string;
    deploymentCount: number;
    delayedConfirmations: number;
    laggingConfirmations: number;
    averageConfirmationMinutes: number;
    unknownConfirmationStarts: number;
    attentionLevel: string;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    networks: string[];
  }>;
}

export function buildFinalityLagSummary(
  deployments: DeploymentRequestEntity[],
  now = new Date(),
): FinalityLagSummary {
  const confirmingDeployments = deployments.filter((deployment) => deployment.status === DeploymentStatus.Confirming);
  const networkState = confirmingDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        delayedConfirmations: number;
        laggingConfirmations: number;
        confirmationMinutes: number[];
        unknownConfirmationStarts: number;
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.network] || {
      deploymentCount: 0,
      delayedConfirmations: 0,
      laggingConfirmations: 0,
      confirmationMinutes: [],
      unknownConfirmationStarts: 0,
    };
    const confirmationMinutes = readConfirmationMinutes(deployment, now);

    current.deploymentCount += 1;

    if (confirmationMinutes !== null) {
      current.confirmationMinutes.push(confirmationMinutes);
    }

    if (confirmationMinutes !== null && confirmationMinutes >= 15) {
      current.laggingConfirmations += 1;
    }

    if (confirmationMinutes !== null && confirmationMinutes >= 5 && confirmationMinutes < 15) {
      current.delayedConfirmations += 1;
    }

    if (confirmationMinutes === null) {
      current.unknownConfirmationStarts += 1;
    }

    memo[deployment.network] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; networks: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyFinalityBucket(deployment, now);
    const current = memo[bucket] || {
      deploymentCount: 0,
      networks: {},
    };

    current.deploymentCount += 1;
    current.networks[deployment.network] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    confirmingDeployments: confirmingDeployments.length,
    delayedConfirmations: confirmingDeployments.filter((deployment) => {
      const minutes = readConfirmationMinutes(deployment, now);
      return minutes !== null && minutes >= 5 && minutes < 15;
    }).length,
    laggingConfirmations: confirmingDeployments.filter((deployment) => {
      const minutes = readConfirmationMinutes(deployment, now);
      return minutes !== null && minutes >= 15;
    }).length,
    averageConfirmationMinutes: average(
      confirmingDeployments
        .map((deployment) => readConfirmationMinutes(deployment, now))
        .filter((value) => value !== null) as number[],
    ),
    stalePhaseRows: deployments.filter((deployment) => {
      return deployment.status === DeploymentStatus.Confirming && readPhase(deployment) === 'broadcasted';
    }).length,
    unknownConfirmationStarts: confirmingDeployments.filter((deployment) => {
      return readConfirmationMinutes(deployment, now) === null;
    }).length,
    attentionNetworks: Object.keys(networkState).filter((network) => {
      return classifyNetworkAttention(networkState[network]) !== 'steady';
    }).length,
    byNetwork: Object.keys(networkState)
      .sort()
      .map((network) => {
        const state = networkState[network];

        return {
          network,
          deploymentCount: state.deploymentCount,
          delayedConfirmations: state.delayedConfirmations,
          laggingConfirmations: state.laggingConfirmations,
          averageConfirmationMinutes: average(state.confirmationMinutes),
          unknownConfirmationStarts: state.unknownConfirmationStarts,
          attentionLevel: classifyNetworkAttention(state),
        };
      }),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        networks: Object.keys(bucketState[bucket].networks).sort(),
      })),
  };
}

function classifyFinalityBucket(deployment: DeploymentRequestEntity, now: Date): string {
  if (deployment.status !== DeploymentStatus.Confirming) {
    return 'outside-confirmation';
  }

  if (readPhase(deployment) === 'broadcasted') {
    return 'phase-drift';
  }

  const confirmationMinutes = readConfirmationMinutes(deployment, now);

  if (confirmationMinutes === null) {
    return 'unknown';
  }

  if (confirmationMinutes >= 15) {
    return 'lagging';
  }

  if (confirmationMinutes >= 5) {
    return 'steady';
  }

  return 'fresh';
}

function readConfirmationMinutes(deployment: DeploymentRequestEntity, now: Date): number | null {
  const confirmationStartedAt = readConfirmationStartedAt(deployment);

  if (!confirmationStartedAt) {
    return null;
  }

  const duration = now.getTime() - confirmationStartedAt.getTime();

  if (duration <= 0) {
    return 0;
  }

  return Math.round(duration / 60000);
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function classifyNetworkAttention(state: {
  deploymentCount: number;
  delayedConfirmations: number;
  laggingConfirmations: number;
  confirmationMinutes: number[];
  unknownConfirmationStarts: number;
}): string {
  if (state.laggingConfirmations > 0 || state.unknownConfirmationStarts > 0) {
    return 'critical';
  }

  if (state.delayedConfirmations > 0) {
    return 'watch';
  }

  return 'steady';
}
