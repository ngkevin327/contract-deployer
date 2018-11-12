import { RecoveryCandidate } from './recovery-candidate';

export interface RecoveryCandidateSummary {
  totalCandidates: number;
  candidatesNeedingRecovery: number;
  criticalCandidates: number;
  snapshotDrivenCandidates: number;
  immediateRecoveryCandidates: number;
  bySeverity: Array<{
    severity: string;
    candidateCount: number;
    signalSources: string[];
  }>;
  byUrgency: Array<{
    urgency: string;
    candidateCount: number;
    statuses: string[];
  }>;
  byStatus: Array<{
    status: string;
    candidateCount: number;
    candidatesNeedingRecovery: number;
    averageActivityLagMs: number;
  }>;
}

export function buildRecoveryCandidateSummary(
  candidates: RecoveryCandidate[],
): RecoveryCandidateSummary {
  const severityState = candidates.reduce<
    Record<string, { candidateCount: number; signalSources: Record<string, boolean> }>
  >((memo, candidate) => {
    const current = memo[candidate.severity] || {
      candidateCount: 0,
      signalSources: {},
    };

    current.candidateCount += 1;
    current.signalSources[candidate.signalSource] = true;
    memo[candidate.severity] = current;
    return memo;
  }, {});
  const statusState = candidates.reduce<
    Record<
      string,
      {
        candidateCount: number;
        candidatesNeedingRecovery: number;
        activityLagMs: number[];
      }
    >
  >((memo, candidate) => {
    const current = memo[candidate.status] || {
      candidateCount: 0,
      candidatesNeedingRecovery: 0,
      activityLagMs: [],
    };

    current.candidateCount += 1;

    if (candidate.shouldRecover) {
      current.candidatesNeedingRecovery += 1;
    }

    if (typeof candidate.activityLagMs === 'number') {
      current.activityLagMs.push(candidate.activityLagMs);
    }

    memo[candidate.status] = current;
    return memo;
  }, {});
  const urgencyState = candidates.reduce<
    Record<string, { candidateCount: number; statuses: Record<string, boolean> }>
  >((memo, candidate) => {
    const current = memo[candidate.urgency] || {
      candidateCount: 0,
      statuses: {},
    };

    current.candidateCount += 1;
    current.statuses[candidate.status] = true;
    memo[candidate.urgency] = current;
    return memo;
  }, {});

  return {
    totalCandidates: candidates.length,
    candidatesNeedingRecovery: candidates.filter((candidate) => candidate.shouldRecover).length,
    criticalCandidates: candidates.filter((candidate) => candidate.severity === 'critical').length,
    snapshotDrivenCandidates: candidates.filter((candidate) => candidate.signalSource === 'snapshot').length,
    immediateRecoveryCandidates: candidates.filter(
      (candidate) => candidate.urgency === 'recover-now',
    ).length,
    bySeverity: Object.keys(severityState)
      .sort()
      .map((severity) => ({
        severity,
        candidateCount: severityState[severity].candidateCount,
        signalSources: Object.keys(severityState[severity].signalSources).sort(),
      })),
    byUrgency: Object.keys(urgencyState)
      .sort()
      .map((urgency) => ({
        urgency,
        candidateCount: urgencyState[urgency].candidateCount,
        statuses: Object.keys(urgencyState[urgency].statuses).sort(),
      })),
    byStatus: Object.keys(statusState)
      .sort()
      .map((status) => ({
        status,
        candidateCount: statusState[status].candidateCount,
        candidatesNeedingRecovery: statusState[status].candidatesNeedingRecovery,
        averageActivityLagMs: average(statusState[status].activityLagMs),
      })),
  };
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}
