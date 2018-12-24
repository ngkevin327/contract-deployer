import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface CompletionWindowSummary {
  completedDeployments: number;
  averageCompletionMinutes: number;
  slowCompletions: number;
  unknownCompletionTimes: number;
  productionSlowCompletions: number;
  byEnvironment: Array<{
    environment: string;
    deploymentCount: number;
    averageCompletionMinutes: number;
    slowCompletions: number;
    unknownCompletionTimes: number;
  }>;
  byNetwork: Array<{
    network: string;
    deploymentCount: number;
    slowCompletions: number;
    unknownCompletionTimes: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    environments: string[];
  }>;
}

export function buildCompletionWindowSummary(
  deployments: DeploymentRequestEntity[],
): CompletionWindowSummary {
  const completed = deployments.filter(
    (deployment) =>
      deployment.status === DeploymentStatus.Succeeded ||
      deployment.status === DeploymentStatus.Failed,
  );
  const environmentState = completed.reduce<
    Record<string, { durations: number[]; slowCompletions: number; unknownCompletionTimes: number }>
  >((memo, deployment) => {
    const environment = deployment.environment || 'unknown';
    const current = memo[environment] || {
      durations: [],
      slowCompletions: 0,
      unknownCompletionTimes: 0,
    };
    const durationMinutes = readCompletionMinutes(deployment);

    if (durationMinutes === null) {
      current.unknownCompletionTimes += 1;
    } else {
      current.durations.push(durationMinutes);

      if (durationMinutes >= 30) {
        current.slowCompletions += 1;
      }
    }

    memo[environment] = current;
    return memo;
  }, {});
  const networkState = completed.reduce<
    Record<string, { deploymentCount: number; slowCompletions: number; unknownCompletionTimes: number }>
  >((memo, deployment) => {
    const network = deployment.network || 'unknown';
    const current = memo[network] || {
      deploymentCount: 0,
      slowCompletions: 0,
      unknownCompletionTimes: 0,
    };
    const durationMinutes = readCompletionMinutes(deployment);

    current.deploymentCount += 1;

    if (durationMinutes === null) {
      current.unknownCompletionTimes += 1;
    } else if (durationMinutes >= 30) {
      current.slowCompletions += 1;
    }

    memo[network] = current;
    return memo;
  }, {});
  const environmentRows = Object.keys(environmentState)
    .sort()
    .map((environment) => ({
      environment,
      deploymentCount:
        environmentState[environment].durations.length +
        environmentState[environment].unknownCompletionTimes,
      averageCompletionMinutes: average(environmentState[environment].durations),
      slowCompletions: environmentState[environment].slowCompletions,
      unknownCompletionTimes: environmentState[environment].unknownCompletionTimes,
    }));
  const bucketState = environmentRows.reduce<
    Record<string, { deploymentCount: number; environments: Record<string, boolean> }>
  >((memo, environment) => {
    const bucket = classifyBucket(
      environment.slowCompletions,
      environment.unknownCompletionTimes,
    );
    const current = memo[bucket] || {
      deploymentCount: 0,
      environments: {},
    };

    current.deploymentCount += environment.deploymentCount;
    current.environments[environment.environment] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    completedDeployments: completed.length,
    averageCompletionMinutes: average(
      completed
        .map((deployment) => readCompletionMinutes(deployment))
        .filter((value): value is number => value !== null),
    ),
    slowCompletions: completed.filter((deployment) => {
      const durationMinutes = readCompletionMinutes(deployment);

      return durationMinutes !== null && durationMinutes >= 30;
    }).length,
    unknownCompletionTimes: completed.filter((deployment) => readCompletionMinutes(deployment) === null).length,
    productionSlowCompletions: completed.filter((deployment) => {
      const durationMinutes = readCompletionMinutes(deployment);

      return deployment.environment === 'production' && durationMinutes !== null && durationMinutes >= 30;
    }).length,
    byEnvironment: environmentRows,
    byNetwork: Object.keys(networkState)
      .sort()
      .map((network) => ({
        network,
        deploymentCount: networkState[network].deploymentCount,
        slowCompletions: networkState[network].slowCompletions,
        unknownCompletionTimes: networkState[network].unknownCompletionTimes,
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

function readCompletionMinutes(deployment: DeploymentRequestEntity): number | null {
  if (!deployment.createdAt) {
    return null;
  }

  const completedAt = readMetadataDate(deployment, 'confirmedAt') || deployment.updatedAt;

  if (!completedAt) {
    return null;
  }

  return Math.round((completedAt.getTime() - deployment.createdAt.getTime()) / 60000);
}

function readMetadataDate(deployment: DeploymentRequestEntity, key: string): Date | null {
  if (!deployment.metadata || typeof deployment.metadata[key] !== 'string') {
    return null;
  }

  const parsed = new Date(deployment.metadata[key] as string);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function classifyBucket(slowCompletions: number, unknownCompletionTimes: number): string {
  if (unknownCompletionTimes > 0) {
    return 'unknown';
  }

  if (slowCompletions > 0) {
    return 'slow';
  }

  return 'steady';
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}
