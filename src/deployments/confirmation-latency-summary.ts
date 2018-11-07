import { readConfirmationStartedAt, readMetadataDate, readPhase } from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface ConfirmationLatencySummary {
  totalConfirmedDeployments: number;
  inFlightConfirmations: number;
  averageConfirmationMinutes: number;
  delayedConfirmations: number;
  staleInFlightConfirmations: number;
  byNetwork: Array<{
    network: string;
    deploymentCount: number;
    averageConfirmationMinutes: number;
    delayedConfirmations: number;
    inFlightConfirmations: number;
    staleInFlightConfirmations: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    environments: string[];
    phases: string[];
  }>;
}

export function buildConfirmationLatencySummary(
  deployments: DeploymentRequestEntity[],
): ConfirmationLatencySummary {
  const confirmedDeployments = deployments.filter((deployment) => readConfirmationMinutes(deployment) !== null);
  const networkState = confirmedDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        confirmationMinutes: number[];
        delayedConfirmations: number;
        inFlightConfirmations: number;
        staleInFlightConfirmations: number;
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.network] || {
      deploymentCount: 0,
      confirmationMinutes: [],
      delayedConfirmations: 0,
      inFlightConfirmations: 0,
      staleInFlightConfirmations: 0,
    };
    const confirmationMinutes = readConfirmationMinutes(deployment);

    current.deploymentCount += 1;

    if (confirmationMinutes !== null) {
      current.confirmationMinutes.push(confirmationMinutes);
    }

    if (confirmationMinutes !== null && confirmationMinutes >= 15) {
      current.delayedConfirmations += 1;
    }

    if (deployment.status === DeploymentStatus.Confirming) {
      current.inFlightConfirmations += 1;

      if (isStaleInFlightConfirmation(deployment)) {
        current.staleInFlightConfirmations += 1;
      }
    }

    memo[deployment.network] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; environments: Record<string, boolean>; phases: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyConfirmationBucket(deployment);
    const phase = readPhase(deployment) || 'unknown';
    const current = memo[bucket] || {
      deploymentCount: 0,
      environments: {},
      phases: {},
    };

    current.deploymentCount += 1;
    current.environments[deployment.environment] = true;
    current.phases[phase] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    totalConfirmedDeployments: confirmedDeployments.length,
    inFlightConfirmations: deployments.filter((deployment) => deployment.status === DeploymentStatus.Confirming).length,
    averageConfirmationMinutes: average(
      confirmedDeployments
        .map((deployment) => readConfirmationMinutes(deployment))
        .filter((value) => value !== null) as number[],
    ),
    delayedConfirmations: confirmedDeployments.filter((deployment) => {
      const confirmationMinutes = readConfirmationMinutes(deployment);
      return confirmationMinutes !== null && confirmationMinutes >= 15;
    }).length,
    staleInFlightConfirmations: deployments.filter((deployment) =>
      isStaleInFlightConfirmation(deployment),
    ).length,
    byNetwork: Object.keys(networkState)
      .sort()
      .map((network) => ({
        network,
        deploymentCount: networkState[network].deploymentCount,
        averageConfirmationMinutes: average(networkState[network].confirmationMinutes),
        delayedConfirmations: networkState[network].delayedConfirmations,
        inFlightConfirmations: networkState[network].inFlightConfirmations,
        staleInFlightConfirmations: networkState[network].staleInFlightConfirmations,
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        environments: Object.keys(bucketState[bucket].environments).sort(),
        phases: Object.keys(bucketState[bucket].phases).sort(),
      })),
  };
}

function readConfirmationMinutes(deployment: DeploymentRequestEntity): number | null {
  const confirmationStartedAt = readConfirmationStartedAt(deployment);
  const confirmedAt = readMetadataDate(deployment, 'confirmedAt');

  if (!confirmationStartedAt || !confirmedAt) {
    return null;
  }

  const duration = confirmedAt.getTime() - confirmationStartedAt.getTime();

  if (duration < 0) {
    return 0;
  }

  return Math.round(duration / 60000);
}

function classifyConfirmationBucket(deployment: DeploymentRequestEntity): string {
  if (isStaleInFlightConfirmation(deployment)) {
    return 'stale-in-flight';
  }

  if (deployment.status === DeploymentStatus.Confirming) {
    return 'in-flight';
  }

  const confirmationMinutes = readConfirmationMinutes(deployment);

  if (confirmationMinutes === null) {
    return 'unknown';
  }

  if (confirmationMinutes <= 5) {
    return 'fast';
  }

  if (confirmationMinutes <= 15) {
    return 'steady';
  }

  return 'delayed';
}

function isStaleInFlightConfirmation(deployment: DeploymentRequestEntity): boolean {
  if (deployment.status !== DeploymentStatus.Confirming) {
    return false;
  }

  const confirmationStartedAt = readConfirmationStartedAt(deployment);

  if (!confirmationStartedAt) {
    return false;
  }

  return (
    Date.now() - confirmationStartedAt.getTime() >= 15 * 60000
      || deployment.currentStep === 'submitted-to-network'
  );
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}
