import { readBroadcastedAt } from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface BroadcastLatencySummary {
  totalBroadcastedDeployments: number;
  averageQueueMinutes: number;
  slowBroadcasts: number;
  currentlyQueued: number;
  byEnvironment: Array<{
    environment: string;
    deploymentCount: number;
    averageQueueMinutes: number;
    slowBroadcasts: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    statuses: string[];
  }>;
}

export function buildBroadcastLatencySummary(
  deployments: DeploymentRequestEntity[],
): BroadcastLatencySummary {
  const broadcastedDeployments = deployments.filter((deployment) => readBroadcastedAt(deployment));
  const environmentState = broadcastedDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        slowBroadcasts: number;
        queueMinutes: number[];
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.environment] || {
      deploymentCount: 0,
      slowBroadcasts: 0,
      queueMinutes: [],
    };
    const queueMinutes = readQueueMinutes(deployment);

    current.deploymentCount += 1;

    if (queueMinutes !== null) {
      current.queueMinutes.push(queueMinutes);
    }

    if (queueMinutes !== null && queueMinutes >= 20) {
      current.slowBroadcasts += 1;
    }

    memo[deployment.environment] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; statuses: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyBroadcastBucket(deployment);
    const current = memo[bucket] || {
      deploymentCount: 0,
      statuses: {},
    };

    current.deploymentCount += 1;
    current.statuses[deployment.status] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    totalBroadcastedDeployments: broadcastedDeployments.length,
    averageQueueMinutes: average(
      broadcastedDeployments
        .map((deployment) => readQueueMinutes(deployment))
        .filter((value) => value !== null) as number[],
    ),
    slowBroadcasts: broadcastedDeployments.filter((deployment) => {
      const queueMinutes = readQueueMinutes(deployment);
      return queueMinutes !== null && queueMinutes >= 20;
    }).length,
    currentlyQueued: deployments.filter((deployment) => deployment.status === DeploymentStatus.Ready).length,
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => ({
        environment,
        deploymentCount: environmentState[environment].deploymentCount,
        averageQueueMinutes: average(environmentState[environment].queueMinutes),
        slowBroadcasts: environmentState[environment].slowBroadcasts,
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        statuses: Object.keys(bucketState[bucket].statuses).sort(),
      })),
  };
}

function readQueueMinutes(deployment: DeploymentRequestEntity): number | null {
  const broadcastedAt = readBroadcastedAt(deployment);

  if (!broadcastedAt || !deployment.lastTransitionAt) {
    return null;
  }

  const duration = broadcastedAt.getTime() - deployment.lastTransitionAt.getTime();

  if (duration < 0) {
    return 0;
  }

  return Math.round(duration / 60000);
}

function classifyBroadcastBucket(deployment: DeploymentRequestEntity): string {
  const queueMinutes = readQueueMinutes(deployment);

  if (deployment.status === DeploymentStatus.Ready) {
    return 'queued';
  }

  if (queueMinutes === null) {
    return 'unknown';
  }

  if (queueMinutes <= 5) {
    return 'fast';
  }

  if (queueMinutes <= 20) {
    return 'steady';
  }

  return 'slow';
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}
