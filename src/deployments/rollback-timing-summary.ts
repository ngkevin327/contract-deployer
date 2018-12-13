import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface RollbackTimingSummary {
  rollbackDeployments: number;
  completedRollbacks: number;
  delayedRollbacks: number;
  averageRollbackMinutes: number;
  unknownRollbackEndings: number;
  byEnvironment: Array<{
    environment: string;
    deploymentCount: number;
    completedRollbacks: number;
    delayedRollbacks: number;
    averageRollbackMinutes: number;
    unknownRollbackEndings: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    environments: string[];
  }>;
}

export function buildRollbackTimingSummary(
  deployments: DeploymentRequestEntity[],
): RollbackTimingSummary {
  const rollbackDeployments = deployments.filter((deployment) => hasRollbackStarted(deployment));
  const environmentState = rollbackDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        completedRollbacks: number;
        delayedRollbacks: number;
        rollbackMinutes: number[];
        unknownRollbackEndings: number;
      }
    >
  >((memo, deployment) => {
    const environment = deployment.environment || 'unknown';
    const current = memo[environment] || {
      deploymentCount: 0,
      completedRollbacks: 0,
      delayedRollbacks: 0,
      rollbackMinutes: [],
      unknownRollbackEndings: 0,
    };
    const rollbackMinutes = readRollbackMinutes(deployment);

    current.deploymentCount += 1;

    if (isRollbackCompleted(deployment)) {
      current.completedRollbacks += 1;
    }

    if (rollbackMinutes !== null) {
      current.rollbackMinutes.push(rollbackMinutes);
    }

    if (rollbackMinutes !== null && rollbackMinutes >= 20) {
      current.delayedRollbacks += 1;
    }

    if (!isRollbackCompleted(deployment)) {
      current.unknownRollbackEndings += 1;
    }

    memo[environment] = current;
    return memo;
  }, {});
  const bucketState = rollbackDeployments.reduce<
    Record<string, { deploymentCount: number; environments: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyRollbackBucket(deployment);
    const current = memo[bucket] || {
      deploymentCount: 0,
      environments: {},
    };

    current.deploymentCount += 1;
    current.environments[deployment.environment || 'unknown'] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    rollbackDeployments: rollbackDeployments.length,
    completedRollbacks: rollbackDeployments.filter((deployment) => isRollbackCompleted(deployment)).length,
    delayedRollbacks: rollbackDeployments.filter((deployment) => {
      const minutes = readRollbackMinutes(deployment);
      return minutes !== null && minutes >= 20;
    }).length,
    averageRollbackMinutes: average(
      rollbackDeployments
        .map((deployment) => readRollbackMinutes(deployment))
        .filter((value) => value !== null) as number[],
    ),
    unknownRollbackEndings: rollbackDeployments.filter((deployment) => !isRollbackCompleted(deployment)).length,
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => ({
        environment,
        deploymentCount: environmentState[environment].deploymentCount,
        completedRollbacks: environmentState[environment].completedRollbacks,
        delayedRollbacks: environmentState[environment].delayedRollbacks,
        averageRollbackMinutes: average(environmentState[environment].rollbackMinutes),
        unknownRollbackEndings: environmentState[environment].unknownRollbackEndings,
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

function hasRollbackStarted(deployment: DeploymentRequestEntity): boolean {
  return Boolean(readMetadataDate(deployment, 'rollbackStartedAt'))
    || deployment.status === DeploymentStatus.RollingBack;
}

function isRollbackCompleted(deployment: DeploymentRequestEntity): boolean {
  return Boolean(readMetadataDate(deployment, 'rollbackCompletedAt'));
}

function readRollbackMinutes(deployment: DeploymentRequestEntity): number | null {
  const startedAt = readMetadataDate(deployment, 'rollbackStartedAt');
  const completedAt = readMetadataDate(deployment, 'rollbackCompletedAt');

  if (!startedAt || !completedAt) {
    return null;
  }

  const duration = completedAt.getTime() - startedAt.getTime();

  if (duration <= 0) {
    return 0;
  }

  return Math.round(duration / 60000);
}

function readMetadataDate(deployment: DeploymentRequestEntity, key: string): Date | null {
  if (!deployment.metadata || typeof deployment.metadata[key] !== 'string') {
    return null;
  }

  const parsed = new Date(deployment.metadata[key] as string);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed;
}

function classifyRollbackBucket(deployment: DeploymentRequestEntity): string {
  if (!hasRollbackStarted(deployment)) {
    return 'outside-rollback';
  }

  if (!isRollbackCompleted(deployment)) {
    return 'incomplete';
  }

  const minutes = readRollbackMinutes(deployment);

  if (minutes !== null && minutes >= 20) {
    return 'delayed';
  }

  return 'completed';
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}
