import { BroadcastSnapshot } from './redis-deployment-coordinator';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface RecoveryCandidate {
  deploymentId: string;
  status: string;
  currentStep: string | null;
  heartbeatLagMs: number | null;
  snapshotLagMs: number | null;
  activityLagMs: number | null;
  snapshotPhase: string | null;
  signalSource: 'heartbeat' | 'snapshot' | 'none';
  shouldRecover: boolean;
  severity: 'healthy' | 'warning' | 'critical';
  reason: string;
}

export function toRecoveryCandidate(
  deployment: DeploymentRequestEntity,
  heartbeat: number | null,
  snapshot: BroadcastSnapshot,
  thresholdMs: number,
  now = Date.now(),
): RecoveryCandidate {
  const heartbeatLagMs = typeof heartbeat === 'number' ? now - heartbeat : null;
  const snapshotLagMs = getSnapshotLagMs(snapshot, now);
  const activityLagMs = pickActivityLagMs(heartbeatLagMs, snapshotLagMs);
  const signalSource = heartbeatLagMs !== null
    ? snapshotLagMs !== null && snapshotLagMs < heartbeatLagMs
      ? 'snapshot'
      : 'heartbeat'
    : snapshotLagMs !== null
      ? 'snapshot'
      : 'none';
  const shouldRecover = activityLagMs === null || activityLagMs >= thresholdMs;
  const severity = !shouldRecover
    ? 'healthy'
    : activityLagMs === null || activityLagMs >= (thresholdMs * 2)
      ? 'critical'
      : 'warning';

  return {
    deploymentId: deployment.id,
    status: deployment.status,
    currentStep: deployment.currentStep,
    heartbeatLagMs,
    snapshotLagMs,
    activityLagMs,
    snapshotPhase: snapshot.phase || null,
    signalSource,
    shouldRecover,
    severity,
    reason: buildCandidateReason(signalSource, shouldRecover, thresholdMs),
  };
}

function getSnapshotLagMs(snapshot: BroadcastSnapshot, now: number): number | null {
  const candidates = [
    snapshot.lastHeartbeatAt,
    snapshot.confirmedAt,
    snapshot.broadcastedAt,
    snapshot.readyAt,
  ].filter((value): value is number => typeof value === 'number');

  if (!candidates.length) {
    return null;
  }

  return now - Math.max(...candidates);
}

function pickActivityLagMs(
  heartbeatLagMs: number | null,
  snapshotLagMs: number | null,
): number | null {
  if (heartbeatLagMs !== null && snapshotLagMs !== null) {
    return Math.min(heartbeatLagMs, snapshotLagMs);
  }

  if (heartbeatLagMs !== null) {
    return heartbeatLagMs;
  }

  return snapshotLagMs;
}

function buildCandidateReason(
  signalSource: RecoveryCandidate['signalSource'],
  shouldRecover: boolean,
  thresholdMs: number,
): string {
  if (!shouldRecover) {
    if (signalSource === 'snapshot') {
      return 'snapshot activity still fresh';
    }

    if (signalSource === 'heartbeat') {
      return 'heartbeat still fresh';
    }

    return 'no activity required yet';
  }

  if (signalSource === 'snapshot') {
    return `snapshot activity exceeded ${thresholdMs}ms`;
  }

  if (signalSource === 'heartbeat') {
    return `heartbeat exceeded ${thresholdMs}ms`;
  }

  return `no heartbeat or snapshot activity within ${thresholdMs}ms`;
}
