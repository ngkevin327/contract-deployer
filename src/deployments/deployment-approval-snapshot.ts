import { resolveApprovalStatus } from './approval-status';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface DeploymentApprovalSnapshot {
  deploymentId: string;
  environment: string;
  approvalRequired: boolean;
  approvalStatus: 'not-required' | 'pending' | 'approved' | 'expired' | 'unknown';
  approvalRequestedAt: Date | null;
  approvalExpiresAt: Date | null;
  approvedAt: Date | null;
  approvedBy: string | null;
  approvedWithOverride: boolean;
  overrideReasonRecorded: boolean;
  canPrepare: boolean;
  expiresInMinutes: number | null;
  waitingMinutes: number;
}

export function toDeploymentApprovalSnapshot(
  deployment: DeploymentRequestEntity,
  approvalRequired: boolean,
  now = new Date(Date.now()),
): DeploymentApprovalSnapshot {
  const expiresInMinutes = deployment.approvalExpiresAt
    ? Math.floor((deployment.approvalExpiresAt.getTime() - now.getTime()) / 60000)
    : null;
  const waitingStart = deployment.approvalRequestedAt || deployment.createdAt;
  const waitingMinutes = Math.max(
    0,
    Math.floor((now.getTime() - waitingStart.getTime()) / 60000),
  );
  const approvalStatus = resolveApprovalStatus(deployment, approvalRequired, now);
  const metadata = deployment.metadata || {};
  const approvedWithOverride =
    typeof metadata.approvedWithOverride === 'boolean'
      ? metadata.approvedWithOverride
      : Boolean(deployment.approvalOverrideReason);

  return {
    deploymentId: deployment.id,
    environment: deployment.environment,
    approvalRequired,
    approvalStatus: approvalStatus as DeploymentApprovalSnapshot['approvalStatus'],
    approvalRequestedAt: deployment.approvalRequestedAt || null,
    approvalExpiresAt: deployment.approvalExpiresAt || null,
    approvedAt: deployment.approvedAt || null,
    approvedBy: deployment.approvedBy || null,
    approvedWithOverride,
    overrideReasonRecorded: Boolean(deployment.approvalOverrideReason),
    canPrepare: !approvalRequired || Boolean(deployment.approvedAt),
    expiresInMinutes,
    waitingMinutes,
  };
}
