import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface DeploymentRetryReview {
  deploymentId: string;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  retryAllowed: boolean;
  reason: string;
}

export function toDeploymentRetryReview(
  deployment: DeploymentRequestEntity,
  maxAttempts: number,
): DeploymentRetryReview {
  const retryAllowed =
    deployment.status === DeploymentStatus.Failed &&
    deployment.attemptCount < maxAttempts;

  return {
    deploymentId: deployment.id,
    status: deployment.status,
    attemptCount: deployment.attemptCount,
    maxAttempts,
    retryAllowed,
    reason: retryAllowed
      ? 'retry budget remains'
      : deployment.status !== DeploymentStatus.Failed
        ? 'deployment has not failed'
        : 'retry budget exhausted',
  };
}
