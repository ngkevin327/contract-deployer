import { DeploymentStatus } from './deployment-request.entity';
import { toRecoveryCandidate } from './recovery-candidate';

describe('toRecoveryCandidate', () => {
  it('marks healthy candidates when the heartbeat is still within threshold', () => {
    const candidate = toRecoveryCandidate(
      {
        id: 'dep-1',
        status: DeploymentStatus.Ready,
        currentStep: 'await-broadcast',
      } as any,
      1000,
      {
        phase: 'ready',
      },
      1000,
      1500,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        deploymentId: 'dep-1',
        shouldRecover: false,
        severity: 'healthy',
        signalSource: 'heartbeat',
        urgency: 'monitor',
      }),
    );
  });

  it('marks warning candidates when the heartbeat just crossed threshold', () => {
    const candidate = toRecoveryCandidate(
      {
        id: 'dep-2',
        status: DeploymentStatus.Broadcasting,
        currentStep: 'submitted-to-network',
      } as any,
      1000,
      {
        phase: 'broadcasting',
      },
      1000,
      2200,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        shouldRecover: true,
        severity: 'warning',
        signalSource: 'heartbeat',
        urgency: 'recover-now',
      }),
    );
  });

  it('marks critical candidates when no heartbeat was recorded', () => {
    const candidate = toRecoveryCandidate(
      {
        id: 'dep-3',
        status: DeploymentStatus.Validating,
        currentStep: 'validate-manifest',
      } as any,
      null,
      {},
      1000,
      3000,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        shouldRecover: true,
        severity: 'critical',
        signalSource: 'none',
        urgency: 'recover-now',
      }),
    );
  });

  it('marks critical candidates when the heartbeat is well beyond twice the threshold', () => {
    const candidate = toRecoveryCandidate(
      {
        id: 'dep-4',
        status: DeploymentStatus.Ready,
        currentStep: 'await-broadcast',
      } as any,
      1000,
      {
        phase: 'ready',
      },
      1000,
      3500,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        shouldRecover: true,
        severity: 'critical',
        urgency: 'recover-now',
      }),
    );
  });

  it('uses recent snapshot activity to keep candidates healthy when heartbeats lag', () => {
    const candidate = toRecoveryCandidate(
      {
        id: 'dep-5',
        status: DeploymentStatus.Broadcasting,
        currentStep: 'submitted-to-network',
      } as any,
      1000,
      {
        phase: 'broadcasting',
        broadcastedAt: 2100,
      },
      1000,
      2500,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        shouldRecover: false,
        severity: 'healthy',
        signalSource: 'snapshot',
        reason: 'snapshot activity still fresh',
        urgency: 'monitor',
      }),
    );
  });

  it('reports snapshot-derived recovery when no heartbeat exists anymore', () => {
    const candidate = toRecoveryCandidate(
      {
        id: 'dep-6',
        status: DeploymentStatus.Ready,
        currentStep: 'await-broadcast',
      } as any,
      null,
      {
        phase: 'claimed',
        readyAt: 1000,
      },
      1000,
      2600,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        shouldRecover: true,
        severity: 'warning',
        signalSource: 'snapshot',
        reason: 'snapshot activity exceeded 1000ms',
        urgency: 'recover-soon',
      }),
    );
  });

  it('keeps ready candidates as recover-soon when they only just crossed the threshold', () => {
    const candidate = toRecoveryCandidate(
      {
        id: 'dep-7',
        status: DeploymentStatus.Ready,
        currentStep: 'await-broadcast',
      } as any,
      1000,
      {
        phase: 'ready',
      },
      1000,
      2200,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        shouldRecover: true,
        severity: 'warning',
        urgency: 'recover-soon',
      }),
    );
  });
});
