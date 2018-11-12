import { buildRecoveryCandidateSummary } from './recovery-candidate-summary';

describe('buildRecoveryCandidateSummary', () => {
  it('summarizes recovery candidate severity and status', () => {
    expect(
      buildRecoveryCandidateSummary([
        {
          deploymentId: 'dep-1',
          status: 'ready',
          currentStep: 'await-broadcast',
          heartbeatLagMs: 120000,
          snapshotLagMs: null,
          activityLagMs: 120000,
          snapshotPhase: 'ready',
          signalSource: 'heartbeat',
          shouldRecover: true,
          severity: 'warning',
          urgency: 'recover-soon',
          reason: 'heartbeat exceeded 90000ms',
        },
        {
          deploymentId: 'dep-2',
          status: 'broadcasting',
          currentStep: 'submitted-to-network',
          heartbeatLagMs: null,
          snapshotLagMs: 250000,
          activityLagMs: 250000,
          snapshotPhase: 'broadcasting',
          signalSource: 'snapshot',
          shouldRecover: true,
          severity: 'critical',
          urgency: 'recover-now',
          reason: 'snapshot activity exceeded 180000ms',
        },
        {
          deploymentId: 'dep-3',
          status: 'ready',
          currentStep: 'await-broadcast',
          heartbeatLagMs: 5000,
          snapshotLagMs: null,
          activityLagMs: 5000,
          snapshotPhase: 'ready',
          signalSource: 'heartbeat',
          shouldRecover: false,
          severity: 'healthy',
          urgency: 'monitor',
          reason: 'heartbeat still fresh',
        },
      ]),
    ).toEqual({
      totalCandidates: 3,
      candidatesNeedingRecovery: 2,
      criticalCandidates: 1,
      snapshotDrivenCandidates: 1,
      immediateRecoveryCandidates: 1,
      bySeverity: [
        {
          severity: 'critical',
          candidateCount: 1,
          signalSources: ['snapshot'],
        },
        {
          severity: 'healthy',
          candidateCount: 1,
          signalSources: ['heartbeat'],
        },
        {
          severity: 'warning',
          candidateCount: 1,
          signalSources: ['heartbeat'],
        },
      ],
      byUrgency: [
        {
          urgency: 'monitor',
          candidateCount: 1,
          statuses: ['ready'],
        },
        {
          urgency: 'recover-now',
          candidateCount: 1,
          statuses: ['broadcasting'],
        },
        {
          urgency: 'recover-soon',
          candidateCount: 1,
          statuses: ['ready'],
        },
      ],
      byStatus: [
        {
          status: 'broadcasting',
          candidateCount: 1,
          candidatesNeedingRecovery: 1,
          averageActivityLagMs: 250000,
        },
        {
          status: 'ready',
          candidateCount: 2,
          candidatesNeedingRecovery: 1,
          averageActivityLagMs: 62500,
        },
      ],
    });
  });

  it('returns empty aggregates when there are no candidates', () => {
    expect(buildRecoveryCandidateSummary([])).toEqual({
      totalCandidates: 0,
      candidatesNeedingRecovery: 0,
      criticalCandidates: 0,
      snapshotDrivenCandidates: 0,
      immediateRecoveryCandidates: 0,
      bySeverity: [],
      byUrgency: [],
      byStatus: [],
    });
  });

  it('keeps zero lag averages when candidates lack activity timing', () => {
    expect(
      buildRecoveryCandidateSummary([
        {
          deploymentId: 'dep-10',
          status: 'validating',
          currentStep: 'validate-manifest',
          heartbeatLagMs: null,
          snapshotLagMs: null,
          activityLagMs: null,
          snapshotPhase: null,
          signalSource: 'none',
          shouldRecover: true,
          severity: 'critical',
          urgency: 'recover-now',
          reason: 'no heartbeat or snapshot activity within 60000ms',
        },
      ]),
    ).toEqual({
      totalCandidates: 1,
      candidatesNeedingRecovery: 1,
      criticalCandidates: 1,
      snapshotDrivenCandidates: 0,
      immediateRecoveryCandidates: 1,
      bySeverity: [
        {
          severity: 'critical',
          candidateCount: 1,
          signalSources: ['none'],
        },
      ],
      byUrgency: [
        {
          urgency: 'recover-now',
          candidateCount: 1,
          statuses: ['validating'],
        },
      ],
      byStatus: [
        {
          status: 'validating',
          candidateCount: 1,
          candidatesNeedingRecovery: 1,
          averageActivityLagMs: 0,
        },
      ],
    });
  });
});
