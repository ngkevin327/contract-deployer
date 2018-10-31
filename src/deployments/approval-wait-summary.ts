import { readApprovalStatus } from './deployment-metadata';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface ApprovalWaitSummary {
  totalRequests: number;
  pendingRequests: number;
  approvedRequests: number;
  expiredRequests: number;
  overdueRequests: number;
  requestsWithOverride: number;
  averageWaitMinutes: number;
  longestPendingWaitMinutes: number;
  byEnvironment: Array<{
    environment: string;
    requestCount: number;
    pendingRequests: number;
    averageWaitMinutes: number;
    overdueRequests: number;
  }>;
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
  const environmentState = approvalDeployments.reduce<
    Record<
      string,
      {
        requestCount: number;
        pendingRequests: number;
        overdueRequests: number;
        waitDurations: number[];
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.environment] || {
      requestCount: 0,
      pendingRequests: 0,
      overdueRequests: 0,
      waitDurations: [],
    };
    const waitMinutes = readWaitMinutes(deployment, now);

    current.requestCount += 1;

    if (waitMinutes !== null) {
      current.waitDurations.push(waitMinutes);
    }

    if (readApprovalStatus(deployment) === 'pending') {
      current.pendingRequests += 1;
    }

    if (isOverdue(deployment, now)) {
      current.overdueRequests += 1;
    }

    memo[deployment.environment] = current;
    return memo;
  }, {});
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
    overdueRequests: approvalDeployments.filter((deployment) => isOverdue(deployment, now)).length,
    requestsWithOverride: approvalDeployments.filter(
      (deployment) => typeof deployment.approvalOverrideReason === 'string',
    ).length,
    averageWaitMinutes: average(waitDurations),
    longestPendingWaitMinutes: pendingDurations.length === 0 ? 0 : Math.max(...pendingDurations),
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => ({
        environment,
        requestCount: environmentState[environment].requestCount,
        pendingRequests: environmentState[environment].pendingRequests,
        averageWaitMinutes: average(environmentState[environment].waitDurations),
        overdueRequests: environmentState[environment].overdueRequests,
      })),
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

function isOverdue(deployment: DeploymentRequestEntity, now: number): boolean {
  return Boolean(
    deployment.approvalExpiresAt &&
      readApprovalStatus(deployment) === 'pending' &&
      deployment.approvalExpiresAt.getTime() < now,
  );
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}
