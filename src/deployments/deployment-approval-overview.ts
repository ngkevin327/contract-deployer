import { readApprovalStatus, readMetadataBoolean } from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface DeploymentApprovalOverview {
  totalManualApprovals: number;
  pendingApprovals: number;
  expiredApprovals: number;
  approvedWithOverride: number;
  productionPending: number;
  byEnvironment: Array<{
    environment: string;
    total: number;
    pending: number;
    expired: number;
  }>;
}

export function buildDeploymentApprovalOverview(
  deployments: DeploymentRequestEntity[],
): DeploymentApprovalOverview {
  const manualApprovalDeployments = deployments.filter((deployment) => {
    const approvalStatus = readApprovalStatus(deployment);

    return approvalStatus !== 'not-required' && approvalStatus !== 'unknown';
  });

  const environmentBuckets = manualApprovalDeployments.reduce<
    Record<string, { total: number; pending: number; expired: number }>
  >((memo, deployment) => {
    const environment = deployment.environment;
    const approvalStatus = readApprovalStatus(deployment);
    const current = memo[environment] || {
      total: 0,
      pending: 0,
      expired: 0,
    };

    current.total += 1;

    if (approvalStatus === 'pending' && deployment.status === DeploymentStatus.Pending) {
      current.pending += 1;
    }

    if (approvalStatus === 'expired') {
      current.expired += 1;
    }

    memo[environment] = current;
    return memo;
  }, {});

  return {
    totalManualApprovals: manualApprovalDeployments.length,
    pendingApprovals: manualApprovalDeployments.filter(
      (deployment) =>
        deployment.status === DeploymentStatus.Pending &&
        readApprovalStatus(deployment) === 'pending',
    ).length,
    expiredApprovals: manualApprovalDeployments.filter(
      (deployment) => readApprovalStatus(deployment) === 'expired',
    ).length,
    approvedWithOverride: manualApprovalDeployments.filter(
      (deployment) => readMetadataBoolean(deployment, 'approvedWithOverride') === true,
    ).length,
    productionPending: manualApprovalDeployments.filter(
      (deployment) =>
        deployment.environment === 'production' &&
        deployment.status === DeploymentStatus.Pending &&
        readApprovalStatus(deployment) === 'pending',
    ).length,
    byEnvironment: Object.keys(environmentBuckets)
      .sort()
      .map((environment) => ({
        environment,
        ...environmentBuckets[environment],
      })),
  };
}
