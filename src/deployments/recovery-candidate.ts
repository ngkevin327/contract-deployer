import { DeploymentRequestEntity } from './deployment-request.entity';

export interface RecoveryCandidate {
  deploymentId: string;
  status: string;
  currentStep: string | null;
  heartbeatLagMs: number | null;
  snapshotPhase: string | null;
  shouldRecover: boolean;
  severity: 'healthy' | 'warning' | 'critical';
  reason: string;
}

export function toRecoveryCandidate(
  deployment: DeploymentRequestEntity,
  heartbeat: number | null,
  snapshotPhase: string | null,
  thresholdMs: number,
  now = Date.now(),
): RecoveryCandidate {
  const heartbeatLagMs = typeof heartbeat === 'number' ? now - heartbeat : null;
  const shouldRecover = heartbeatLagMs === null || heartbeatLagMs >= thresholdMs;
  const severity = !shouldRecover
    ? 'healthy'
    : heartbeatLagMs === null || heartbeatLagMs >= (thresholdMs * 2)
      ? 'critical'
      : 'warning';

  return {
    deploymentId: deployment.id,
    status: deployment.status,
    currentStep: deployment.currentStep,
    heartbeatLagMs,
    snapshotPhase,
    shouldRecover,
    severity,
    reason: shouldRecover
      ? `heartbeat exceeded ${thresholdMs}ms`
      : 'heartbeat still fresh',
  };
}
