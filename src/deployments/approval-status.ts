import { DeploymentRequestEntity } from './deployment-request.entity';

export function isApprovalExpired(
  deployment: Pick<DeploymentRequestEntity, 'approvedAt' | 'approvalExpiresAt'>,
  now = new Date(Date.now()),
): boolean {
  return (
    !deployment.approvedAt &&
    Boolean(deployment.approvalExpiresAt) &&
    deployment.approvalExpiresAt!.getTime() <= now.getTime()
  );
}

export function resolveApprovalStatus(
  deployment: Pick<DeploymentRequestEntity, 'metadata' | 'approvedAt' | 'approvalExpiresAt'>,
  approvalRequired: boolean,
  now = new Date(Date.now()),
): 'not-required' | 'pending' | 'approved' | 'expired' | 'unknown' {
  if (!approvalRequired) {
    return 'not-required';
  }

  if (isApprovalExpired(deployment, now)) {
    return 'expired';
  }

  if (deployment.approvedAt) {
    return 'approved';
  }

  const metadata = deployment.metadata || {};

  if (typeof metadata.approvalStatus === 'string') {
    return metadata.approvalStatus as 'pending' | 'approved' | 'unknown';
  }

  return 'unknown';
}

export function buildExpiredApprovalMetadata(
  metadata: Record<string, unknown> | null,
  now = new Date(Date.now()),
): Record<string, unknown> {
  return {
    ...(metadata || {}),
    approvalStatus: 'expired',
    approvalExpiredAt: now.toISOString(),
  };
}
