import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { readApprovalStatus } from './deployment-metadata';

export interface ApprovalExpirySummary {
  totalTrackedDeployments: number;
  pendingApprovals: number;
  expiredApprovals: number;
  expiringWithinThirtyMinutes: number;
  approvedAfterExpiry: number;
  overrideApprovedAfterExpiry: number;
  missingExpiryWindows: number;
  oldestPendingMinutes: number;
  byEnvironment: Array<{
    environment: string;
    pendingApprovals: number;
    expiredApprovals: number;
    expiringSoon: number;
    approvedAfterExpiry: number;
    oldestPendingMinutes: number;
  }>;
  windows: Array<{
    window: string;
    deploymentCount: number;
    statuses: string[];
  }>;
}

export function buildApprovalExpirySummary(
  deployments: DeploymentRequestEntity[],
  now = new Date(),
): ApprovalExpirySummary {
  const trackedDeployments = deployments.filter(shouldTrackApproval);
  const environmentState = trackedDeployments.reduce<
    Record<
      string,
      {
        pendingApprovals: number;
        expiredApprovals: number;
        expiringSoon: number;
        approvedAfterExpiry: number;
        oldestPendingMinutes: number;
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.environment] || {
      pendingApprovals: 0,
      expiredApprovals: 0,
      expiringSoon: 0,
      approvedAfterExpiry: 0,
      oldestPendingMinutes: 0,
    };

    if (isPendingApproval(deployment)) {
      current.pendingApprovals += 1;
      current.oldestPendingMinutes = Math.max(
        current.oldestPendingMinutes,
        readPendingMinutes(deployment, now),
      );
    }

    if (isExpiredApproval(deployment, now)) {
      current.expiredApprovals += 1;
    }

    if (isExpiringSoon(deployment, now)) {
      current.expiringSoon += 1;
    }

    if (wasApprovedAfterExpiry(deployment)) {
      current.approvedAfterExpiry += 1;
    }

    memo[deployment.environment] = current;
    return memo;
  }, {});
  const windowState = trackedDeployments.reduce<
    Record<string, { deploymentCount: number; statuses: Record<string, boolean> }>
  >((memo, deployment) => {
    const window = classifyApprovalWindow(deployment, now);
    const current = memo[window] || {
      deploymentCount: 0,
      statuses: {},
    };

    current.deploymentCount += 1;
    current.statuses[deployment.status] = true;
    memo[window] = current;
    return memo;
  }, {});

  return {
    totalTrackedDeployments: trackedDeployments.length,
    pendingApprovals: trackedDeployments.filter((deployment) => isPendingApproval(deployment)).length,
    expiredApprovals: trackedDeployments.filter((deployment) => isExpiredApproval(deployment, now)).length,
    expiringWithinThirtyMinutes: trackedDeployments.filter((deployment) => isExpiringSoon(deployment, now)).length,
    approvedAfterExpiry: trackedDeployments.filter((deployment) => wasApprovedAfterExpiry(deployment)).length,
    overrideApprovedAfterExpiry: trackedDeployments.filter((deployment) => wasOverrideApprovedAfterExpiry(deployment)).length,
    missingExpiryWindows: trackedDeployments.filter((deployment) => !deployment.approvalExpiresAt).length,
    oldestPendingMinutes: trackedDeployments.reduce((oldest, deployment) => {
      if (!isPendingApproval(deployment)) {
        return oldest;
      }

      return Math.max(oldest, readPendingMinutes(deployment, now));
    }, 0),
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => ({
        environment,
        pendingApprovals: environmentState[environment].pendingApprovals,
        expiredApprovals: environmentState[environment].expiredApprovals,
        expiringSoon: environmentState[environment].expiringSoon,
        approvedAfterExpiry: environmentState[environment].approvedAfterExpiry,
        oldestPendingMinutes: environmentState[environment].oldestPendingMinutes,
      })),
    windows: Object.keys(windowState)
      .sort()
      .map((window) => ({
        window,
        deploymentCount: windowState[window].deploymentCount,
        statuses: Object.keys(windowState[window].statuses).sort(),
      })),
  };
}

function shouldTrackApproval(deployment: DeploymentRequestEntity): boolean {
  return readApprovalStatus(deployment) !== 'not-required' || Boolean(deployment.approvalRequestedAt);
}

function isPendingApproval(deployment: DeploymentRequestEntity): boolean {
  return readApprovalStatus(deployment) === 'pending' && deployment.status === DeploymentStatus.Pending;
}

function isExpiredApproval(deployment: DeploymentRequestEntity, now: Date): boolean {
  if (!deployment.approvalExpiresAt) {
    return false;
  }

  if (readApprovalStatus(deployment) === 'expired') {
    return true;
  }

  return !deployment.approvedAt && deployment.approvalExpiresAt.getTime() <= now.getTime();
}

function isExpiringSoon(deployment: DeploymentRequestEntity, now: Date): boolean {
  if (!deployment.approvalExpiresAt || deployment.approvedAt) {
    return false;
  }

  const remainingMs = deployment.approvalExpiresAt.getTime() - now.getTime();

  return remainingMs > 0 && remainingMs <= 30 * 60000;
}

function wasApprovedAfterExpiry(deployment: DeploymentRequestEntity): boolean {
  return Boolean(
    deployment.approvedAt
      && deployment.approvalExpiresAt
      && deployment.approvedAt.getTime() > deployment.approvalExpiresAt.getTime(),
  );
}

function wasOverrideApprovedAfterExpiry(deployment: DeploymentRequestEntity): boolean {
  return Boolean(wasApprovedAfterExpiry(deployment) && deployment.approvalOverrideReason);
}

function classifyApprovalWindow(deployment: DeploymentRequestEntity, now: Date): string {
  if (!deployment.approvalExpiresAt) {
    return 'missing-expiry';
  }

  if (wasOverrideApprovedAfterExpiry(deployment)) {
    return 'override-approved-late';
  }

  if (wasApprovedAfterExpiry(deployment)) {
    return 'approved-late';
  }

  if (isExpiredApproval(deployment, now)) {
    return 'expired';
  }

  if (isExpiringSoon(deployment, now)) {
    return 'expiring-soon';
  }

  if (deployment.approvedAt) {
    return 'approved';
  }

  return 'healthy';
}

function readPendingMinutes(deployment: DeploymentRequestEntity, now: Date): number {
  if (!deployment.approvalRequestedAt) {
    return 0;
  }

  const durationMs = now.getTime() - deployment.approvalRequestedAt.getTime();

  if (durationMs <= 0) {
    return 0;
  }

  return Math.round(durationMs / 60000);
}
