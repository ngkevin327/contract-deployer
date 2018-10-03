import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface DeploymentRetryReview {
  deploymentId: string;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  retryAllowed: boolean;
  reason: string;
  failureCategory: string | null;
  operatorAction: string | null;
  retryBlockedByPolicy: boolean;
}

export function toDeploymentRetryReview(
  deployment: DeploymentRequestEntity,
  maxAttempts: number,
): DeploymentRetryReview {
  const failureCategory =
    deployment.metadata && typeof deployment.metadata.failureCategory === 'string'
      ? deployment.metadata.failureCategory
      : null;
  const operatorAction =
    deployment.metadata && typeof deployment.metadata.failureOperatorAction === 'string'
      ? deployment.metadata.failureOperatorAction
      : null;
  const retryBlockedByPolicy =
    deployment.metadata &&
    typeof deployment.metadata.retryableFailure === 'boolean' &&
    deployment.metadata.retryableFailure === false;
  const retryAllowed =
    deployment.status === DeploymentStatus.Failed &&
    deployment.attemptCount < maxAttempts &&
    !retryBlockedByPolicy;

  return {
    deploymentId: deployment.id,
    status: deployment.status,
    attemptCount: deployment.attemptCount,
    maxAttempts,
    retryAllowed,
    failureCategory,
    operatorAction,
    retryBlockedByPolicy: Boolean(retryBlockedByPolicy),
    reason: retryAllowed
      ? 'retry budget remains'
      : retryBlockedByPolicy
        ? 'retry blocked by failure policy'
      : deployment.status !== DeploymentStatus.Failed
        ? 'deployment has not failed'
        : 'retry budget exhausted',
  };
}
