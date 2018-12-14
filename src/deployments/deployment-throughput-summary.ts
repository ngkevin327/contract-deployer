import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface DeploymentThroughputSummary {
  totalDeployments: number;
  completedDeployments: number;
  failedDeployments: number;
  activeDeployments: number;
  averageCompletionMinutes: number;
  stalledActiveDeployments: number;
  byEnvironment: Array<{
    environment: string;
    deploymentCount: number;
    completedDeployments: number;
    failedDeployments: number;
    activeDeployments: number;
    averageCompletionMinutes: number;
    stalledActiveDeployments: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    environments: string[];
  }>;
}

export function buildDeploymentThroughputSummary(
  deployments: DeploymentRequestEntity[],
): DeploymentThroughputSummary {
  const environmentState = deployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        completedDeployments: number;
        failedDeployments: number;
        activeDeployments: number;
        completionMinutes: number[];
        stalledActiveDeployments: number;
      }
    >
  >((memo, deployment) => {
    const environment = deployment.environment || 'unknown';
    const current = memo[environment] || {
      deploymentCount: 0,
      completedDeployments: 0,
      failedDeployments: 0,
      activeDeployments: 0,
      completionMinutes: [],
      stalledActiveDeployments: 0,
    };
    const completionMinutes = readCompletionMinutes(deployment);

    current.deploymentCount += 1;

    if (deployment.status === DeploymentStatus.Succeeded) {
      current.completedDeployments += 1;
    }

    if (deployment.status === DeploymentStatus.Failed) {
      current.failedDeployments += 1;
    }

    if (isActive(deployment.status)) {
      current.activeDeployments += 1;
    }

    if (completionMinutes !== null) {
      current.completionMinutes.push(completionMinutes);
    }

    if (isStalledActive(deployment)) {
      current.stalledActiveDeployments += 1;
    }

    memo[environment] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; environments: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyThroughputBucket(deployment);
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
    totalDeployments: deployments.length,
    completedDeployments: deployments.filter((deployment) => deployment.status === DeploymentStatus.Succeeded).length,
    failedDeployments: deployments.filter((deployment) => deployment.status === DeploymentStatus.Failed).length,
    activeDeployments: deployments.filter((deployment) => isActive(deployment.status)).length,
    averageCompletionMinutes: average(
      deployments
        .map((deployment) => readCompletionMinutes(deployment))
        .filter((value) => value !== null) as number[],
    ),
    stalledActiveDeployments: deployments.filter((deployment) => isStalledActive(deployment)).length,
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => ({
        environment,
        deploymentCount: environmentState[environment].deploymentCount,
        completedDeployments: environmentState[environment].completedDeployments,
        failedDeployments: environmentState[environment].failedDeployments,
        activeDeployments: environmentState[environment].activeDeployments,
        averageCompletionMinutes: average(environmentState[environment].completionMinutes),
        stalledActiveDeployments: environmentState[environment].stalledActiveDeployments,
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
  if (!deployment.createdAt || !deployment.updatedAt) {
    return null;
  }

  if (deployment.status !== DeploymentStatus.Succeeded && deployment.status !== DeploymentStatus.Failed) {
    return null;
  }

  const duration = deployment.updatedAt.getTime() - deployment.createdAt.getTime();

  if (duration <= 0) {
    return 0;
  }

  return Math.round(duration / 60000);
}

function isActive(status: DeploymentStatus): boolean {
  return [
    DeploymentStatus.Pending,
    DeploymentStatus.Validating,
    DeploymentStatus.Ready,
    DeploymentStatus.Broadcasting,
    DeploymentStatus.Confirming,
    DeploymentStatus.RollingBack,
  ].includes(status);
}

function isStalledActive(deployment: DeploymentRequestEntity): boolean {
  if (!isActive(deployment.status) || !deployment.lastTransitionAt) {
    return false;
  }

  return (deployment.updatedAt.getTime() - deployment.lastTransitionAt.getTime()) >= 30 * 60000;
}

function classifyThroughputBucket(deployment: DeploymentRequestEntity): string {
  if (deployment.status === DeploymentStatus.Succeeded) {
    return 'completed';
  }

  if (deployment.status === DeploymentStatus.Failed) {
    return 'failed';
  }

  if (isStalledActive(deployment)) {
    return 'stalled-active';
  }

  if (isActive(deployment.status)) {
    return 'active';
  }

  return 'other';
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}
