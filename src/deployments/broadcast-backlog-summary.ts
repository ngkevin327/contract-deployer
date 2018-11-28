import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { readApprovalStatus, readPhase } from './deployment-metadata';

export interface BroadcastBacklogSummary {
  queuedDeployments: number;
  blockedApprovals: number;
  expiredApprovals: number;
  staleReadyDeployments: number;
  inflightBroadcasts: number;
  attentionEnvironments: number;
  byEnvironment: Array<{
    environment: string;
    queuedDeployments: number;
    blockedApprovals: number;
    expiredApprovals: number;
    staleReadyDeployments: number;
    oldestReadyMinutes: number;
    attentionLevel: string;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    statuses: string[];
  }>;
}

export function buildBroadcastBacklogSummary(
  deployments: DeploymentRequestEntity[],
  now = new Date(),
): BroadcastBacklogSummary {
  const queuedDeployments = deployments.filter((deployment) => isQueuedForBroadcast(deployment));
  const environmentState = queuedDeployments.reduce<
    Record<
      string,
      {
        queuedDeployments: number;
        blockedApprovals: number;
        expiredApprovals: number;
        staleReadyDeployments: number;
        oldestReadyMinutes: number;
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.environment] || {
      queuedDeployments: 0,
      blockedApprovals: 0,
      expiredApprovals: 0,
      staleReadyDeployments: 0,
      oldestReadyMinutes: 0,
    };
    const readyMinutes = readReadyMinutes(deployment, now);

    current.queuedDeployments += 1;
    current.oldestReadyMinutes = Math.max(current.oldestReadyMinutes, readyMinutes);

    if (isApprovalBlocked(deployment)) {
      current.blockedApprovals += 1;
    }

    if (isExpiredApproval(deployment)) {
      current.expiredApprovals += 1;
    }

    if (readyMinutes >= 20) {
      current.staleReadyDeployments += 1;
    }

    memo[deployment.environment] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; statuses: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyBacklogBucket(deployment, now);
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
    queuedDeployments: queuedDeployments.length,
    blockedApprovals: queuedDeployments.filter((deployment) => isApprovalBlocked(deployment)).length,
    expiredApprovals: deployments.filter((deployment) => isExpiredApproval(deployment)).length,
    staleReadyDeployments: queuedDeployments.filter((deployment) => readReadyMinutes(deployment, now) >= 20).length,
    inflightBroadcasts: deployments.filter((deployment) => deployment.status === DeploymentStatus.Broadcasting).length,
    attentionEnvironments: Object.keys(environmentState).filter((environment) => {
      return classifyEnvironmentAttention(environmentState[environment]) !== 'steady';
    }).length,
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => {
        const state = environmentState[environment];

        return {
          environment,
          queuedDeployments: state.queuedDeployments,
          blockedApprovals: state.blockedApprovals,
          expiredApprovals: state.expiredApprovals,
          staleReadyDeployments: state.staleReadyDeployments,
          oldestReadyMinutes: state.oldestReadyMinutes,
          attentionLevel: classifyEnvironmentAttention(state),
        };
      }),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        statuses: Object.keys(bucketState[bucket].statuses).sort(),
      })),
  };
}

function isQueuedForBroadcast(deployment: DeploymentRequestEntity): boolean {
  return deployment.status === DeploymentStatus.Ready || isApprovalBlocked(deployment);
}

function isApprovalBlocked(deployment: DeploymentRequestEntity): boolean {
  return deployment.status === DeploymentStatus.Pending && readApprovalStatus(deployment) === 'approved';
}

function isExpiredApproval(deployment: DeploymentRequestEntity): boolean {
  return deployment.status === DeploymentStatus.Pending && readApprovalStatus(deployment) === 'expired';
}

function readReadyMinutes(deployment: DeploymentRequestEntity, now: Date): number {
  if (!deployment.lastTransitionAt) {
    return 0;
  }

  const duration = now.getTime() - deployment.lastTransitionAt.getTime();

  if (duration <= 0) {
    return 0;
  }

  return Math.round(duration / 60000);
}

function classifyBacklogBucket(deployment: DeploymentRequestEntity, now: Date): string {
  if (isApprovalBlocked(deployment)) {
    return 'awaiting-worker-claim';
  }

  if (isExpiredApproval(deployment)) {
    return 'expired-approval';
  }

  if (deployment.status === DeploymentStatus.Broadcasting) {
    return 'inflight';
  }

  if (deployment.status !== DeploymentStatus.Ready) {
    return 'outside-backlog';
  }

  if (readPhase(deployment) === 'confirming') {
    return 'phase-drift';
  }

  const readyMinutes = readReadyMinutes(deployment, now);

  if (readyMinutes >= 20) {
    return 'stale';
  }

  if (readyMinutes >= 5) {
    return 'warming';
  }

  return 'fresh';
}

function classifyEnvironmentAttention(state: {
  queuedDeployments: number;
  blockedApprovals: number;
  expiredApprovals: number;
  staleReadyDeployments: number;
  oldestReadyMinutes: number;
}): string {
  if (state.expiredApprovals > 0 || state.staleReadyDeployments >= 2) {
    return 'critical';
  }

  if (state.blockedApprovals > 0 || state.oldestReadyMinutes >= 15) {
    return 'watch';
  }

  return 'steady';
}
