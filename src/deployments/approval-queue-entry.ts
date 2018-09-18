import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface ApprovalQueueEntry {
  deploymentId: string;
  releaseId: string;
  contractName: string;
  environment: string;
  network: string;
  requestedBy: string;
  currentStep: string | null;
  requestedAt: Date;
  approvalExpiresAt: Date | null;
  waitingMinutes: number;
  expiresInMinutes: number | null;
  approvalStatus: 'pending' | 'expired' | 'approved' | 'not-required' | 'unknown';
  approvedBy: string | null;
  approvedWithOverride: boolean;
  requestExpired: boolean;
  status: DeploymentStatus;
}

export function toApprovalQueueEntry(
  deployment: DeploymentRequestEntity,
  now = new Date(Date.now()),
): ApprovalQueueEntry {
  const metadata = deployment.metadata || {};
  const rawApprovalStatus =
    typeof metadata.approvalStatus === 'string'
      ? metadata.approvalStatus
      : 'unknown';
  const approvedWithOverride =
    typeof metadata.approvedWithOverride === 'boolean'
      ? metadata.approvedWithOverride
      : false;
  const requestedAt = deployment.approvalRequestedAt || deployment.createdAt;
  const waitingMinutes = Math.max(
    0,
    Math.floor((now.getTime() - requestedAt.getTime()) / 60000),
  );
  const expiresInMinutes = deployment.approvalExpiresAt
    ? Math.floor((deployment.approvalExpiresAt.getTime() - now.getTime()) / 60000)
    : null;
  const requestExpired =
    Boolean(deployment.approvalExpiresAt) &&
    deployment.approvalExpiresAt!.getTime() <= now.getTime();
  const approvalStatus =
    requestExpired && rawApprovalStatus === 'pending'
      ? 'expired'
      : rawApprovalStatus;

  return {
    deploymentId: deployment.id,
    releaseId: deployment.releaseId,
    contractName: deployment.contractName,
    environment: deployment.environment,
    network: deployment.network,
    requestedBy: deployment.requestedBy,
    currentStep: deployment.currentStep,
    requestedAt,
    approvalExpiresAt: deployment.approvalExpiresAt,
    waitingMinutes,
    expiresInMinutes,
    approvalStatus: approvalStatus as ApprovalQueueEntry['approvalStatus'],
    approvedBy: deployment.approvedBy,
    approvedWithOverride,
    requestExpired,
    status: deployment.status,
  };
}
