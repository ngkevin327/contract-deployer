import { readApprovalStatus } from './deployment-metadata';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface ApprovalWaitSummary {
  totalRequests: number;
  pendingRequests: number;
  approvedRequests: number;
  expiredRequests: number;
  averageWaitMinutes: number;
  longestPendingWaitMinutes: number;
  buckets: Array<{
    bucket: string;
    requestCount: number;
    releaseIds: string[];
    environments: string[];
  }>;
}

export function buildApprovalWaitSummary(
  deployments: DeploymentRequestEntity[],
): ApprovalWaitSummary {
  const approvalDeployments = deployments.filter((deployment) => deployment.approvalRequestedAt);
  const now = Date.now();
  const waitDurations = approvalDeployments
    .map((deployment) => readWaitMinutes(deployment, now))
    .filter((value) => value !== null) as number[];
  const pendingDurations = approvalDeployments
    .filter((deployment) => readApprovalStatus(deployment) === 'pending')
    .map((deployment) => readWaitMinutes(deployment, now))
    .filter((value) => value !== null) as number[];
  const bucketState = approvalDeployments.reduce<
    Record<
      string,
      {
        requestCount: number;
        releaseIds: Record<string, boolean>;
        environments: Record<string, boolean>;
      }
    >
  >((memo, deployment) => {
    const bucket = classifyApprovalWaitBucket(deployment, now);
    const current = memo[bucket] || {
      requestCount: 0,
      releaseIds: {},
      environments: {},
    };

    current.requestCount += 1;
    current.releaseIds[deployment.releaseId] = true;
    current.environments[deployment.environment] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    totalRequests: approvalDeployments.length,
    pendingRequests: approvalDeployments.filter(
      (deployment) => readApprovalStatus(deployment) === 'pending',
    ).length,
    approvedRequests: approvalDeployments.filter(
      (deployment) => readApprovalStatus(deployment) === 'approved',
    ).length,
    expiredRequests: approvalDeployments.filter(
      (deployment) => readApprovalStatus(deployment) === 'expired',
    ).length,
    averageWaitMinutes: average(waitDurations),
    longestPendingWaitMinutes: pendingDurations.length === 0 ? 0 : Math.max(...pendingDurations),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        requestCount: bucketState[bucket].requestCount,
        releaseIds: Object.keys(bucketState[bucket].releaseIds).sort(),
        environments: Object.keys(bucketState[bucket].environments).sort(),
      })),
  };
}

function readWaitMinutes(deployment: DeploymentRequestEntity, now: number): number | null {
  if (!deployment.approvalRequestedAt) {
    return null;
  }

  const completedAt =
    deployment.approvedAt ||
    (readApprovalStatus(deployment) === 'expired' ? deployment.approvalExpiresAt : null);
  const endTime = completedAt ? completedAt.getTime() : now;

  if (endTime < deployment.approvalRequestedAt.getTime()) {
    return 0;
  }

  return Math.round((endTime - deployment.approvalRequestedAt.getTime()) / 60000);
}

function classifyApprovalWaitBucket(
  deployment: DeploymentRequestEntity,
  now: number,
): string {
  const waitMinutes = readWaitMinutes(deployment, now) || 0;
  const status = readApprovalStatus(deployment);

  if (status === 'expired') {
    return 'expired';
  }

  if (status === 'approved') {
    if (waitMinutes <= 15) {
      return 'approved-fast';
    }

    if (waitMinutes <= 45) {
      return 'approved-aging';
    }

    return 'approved-slow';
  }

  if (waitMinutes <= 15) {
    return 'pending-fresh';
  }

  if (waitMinutes <= 45) {
    return 'pending-aging';
  }

  return 'pending-stale';
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}
