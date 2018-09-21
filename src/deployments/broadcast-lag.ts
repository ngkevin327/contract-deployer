import { BroadcastSnapshot } from './redis-deployment-coordinator';

export interface BroadcastLagSummary {
  mostRecentActivityAt: number | null;
  activityLagMs: number | null;
  activitySource: 'heartbeat' | 'snapshot' | 'none';
  lagBucket: 'fresh' | 'delayed' | 'stalled';
}

export function summarizeBroadcastLag(
  heartbeat: number | null,
  snapshot: BroadcastSnapshot,
  now = Date.now(),
): BroadcastLagSummary {
  const snapshotActivity = getMostRecentSnapshotActivity(snapshot);
  const mostRecentActivityAt = getMostRecentTimestamp(heartbeat, snapshotActivity);
  const activitySource = !mostRecentActivityAt
    ? 'none'
    : heartbeat !== null && heartbeat === mostRecentActivityAt
      ? 'heartbeat'
      : 'snapshot';
  const activityLagMs =
    typeof mostRecentActivityAt === 'number'
      ? now - mostRecentActivityAt
      : null;

  return {
    mostRecentActivityAt,
    activityLagMs,
    activitySource,
    lagBucket: classifyLagBucket(activityLagMs),
  };
}

function getMostRecentSnapshotActivity(snapshot: BroadcastSnapshot): number | null {
  const timestamps = [
    snapshot.readyAt,
    snapshot.broadcastedAt,
    snapshot.confirmedAt,
    snapshot.lastHeartbeatAt,
  ].filter((value): value is number => typeof value === 'number');

  if (!timestamps.length) {
    return null;
  }

  return Math.max(...timestamps);
}

function getMostRecentTimestamp(
  heartbeat: number | null,
  snapshotActivity: number | null,
): number | null {
  if (typeof heartbeat === 'number' && typeof snapshotActivity === 'number') {
    return Math.max(heartbeat, snapshotActivity);
  }

  if (typeof heartbeat === 'number') {
    return heartbeat;
  }

  return snapshotActivity;
}

function classifyLagBucket(activityLagMs: number | null): BroadcastLagSummary['lagBucket'] {
  if (activityLagMs === null || activityLagMs <= 30000) {
    return 'fresh';
  }

  if (activityLagMs <= 120000) {
    return 'delayed';
  }

  return 'stalled';
}
