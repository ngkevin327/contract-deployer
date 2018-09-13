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
      'ready',
      1000,
      1500,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        deploymentId: 'dep-1',
        shouldRecover: false,
        severity: 'healthy',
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
      'broadcasting',
      1000,
      2200,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        shouldRecover: true,
        severity: 'warning',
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
      null,
      1000,
      3000,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        shouldRecover: true,
        severity: 'critical',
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
      'ready',
      1000,
      3500,
    );

    expect(candidate).toEqual(
      expect.objectContaining({
        shouldRecover: true,
        severity: 'critical',
      }),
    );
  });
});
