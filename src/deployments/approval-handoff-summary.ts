import { readApprovalStatus } from './deployment-metadata';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface ApprovalHandoffSummary {
  pendingApprovals: number;
  approvedDeployments: number;
  overrideApprovals: number;
  averageApprovalMinutes: number;
  unknownApprovalTimes: number;
  byApprover: Array<{
    approvedBy: string;
    deploymentCount: number;
    overrideApprovals: number;
    averageApprovalMinutes: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    approvalStatuses: string[];
  }>;
}

export function buildApprovalHandoffSummary(
  deployments: DeploymentRequestEntity[],
): ApprovalHandoffSummary {
  const approvalTracked = deployments.filter((deployment) => {
    return readApprovalStatus(deployment) !== 'not-required';
  });
  const approverState = approvalTracked.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        overrideApprovals: number;
        approvalMinutes: number[];
      }
    >
  >((memo, deployment) => {
    if (!deployment.approvedBy) {
      return memo;
    }

    const current = memo[deployment.approvedBy] || {
      deploymentCount: 0,
      overrideApprovals: 0,
      approvalMinutes: [],
    };
    const approvalMinutes = readApprovalMinutes(deployment);

    current.deploymentCount += 1;

    if (deployment.approvalOverrideReason) {
      current.overrideApprovals += 1;
    }

    if (approvalMinutes !== null) {
      current.approvalMinutes.push(approvalMinutes);
    }

    memo[deployment.approvedBy] = current;
    return memo;
  }, {});
  const bucketState = approvalTracked.reduce<
    Record<string, { deploymentCount: number; approvalStatuses: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyApprovalBucket(deployment);
    const current = memo[bucket] || {
      deploymentCount: 0,
      approvalStatuses: {},
    };
    const approvalStatus = readApprovalStatus(deployment);

    current.deploymentCount += 1;
    current.approvalStatuses[approvalStatus] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    pendingApprovals: approvalTracked.filter((deployment) => readApprovalStatus(deployment) === 'pending').length,
    approvedDeployments: approvalTracked.filter((deployment) => readApprovalStatus(deployment) === 'approved').length,
    overrideApprovals: approvalTracked.filter((deployment) => Boolean(deployment.approvalOverrideReason)).length,
    averageApprovalMinutes: average(
      approvalTracked
        .map((deployment) => readApprovalMinutes(deployment))
        .filter((value) => value !== null) as number[],
    ),
    unknownApprovalTimes: approvalTracked.filter((deployment) => {
      return readApprovalStatus(deployment) === 'approved' && readApprovalMinutes(deployment) === null;
    }).length,
    byApprover: Object.keys(approverState)
      .sort()
      .map((approvedBy) => ({
        approvedBy,
        deploymentCount: approverState[approvedBy].deploymentCount,
        overrideApprovals: approverState[approvedBy].overrideApprovals,
        averageApprovalMinutes: average(approverState[approvedBy].approvalMinutes),
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        approvalStatuses: Object.keys(bucketState[bucket].approvalStatuses).sort(),
      })),
  };
}

function readApprovalMinutes(deployment: DeploymentRequestEntity): number | null {
  if (!deployment.approvalRequestedAt || !deployment.approvedAt) {
    return null;
  }

  const duration = deployment.approvedAt.getTime() - deployment.approvalRequestedAt.getTime();

  if (duration <= 0) {
    return 0;
  }

  return Math.round(duration / 60000);
}

function classifyApprovalBucket(deployment: DeploymentRequestEntity): string {
  const approvalStatus = readApprovalStatus(deployment);

  if (approvalStatus === 'pending') {
    return 'awaiting-approval';
  }

  if (approvalStatus === 'expired') {
    return 'expired';
  }

  if (deployment.approvalOverrideReason) {
    return 'approved-with-override';
  }

  if (approvalStatus === 'approved') {
    return 'approved';
  }

  return 'other';
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}
