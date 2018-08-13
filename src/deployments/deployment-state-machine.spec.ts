import { DeploymentStateMachine } from './deployment-state-machine';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

describe('DeploymentStateMachine', () => {
  it('marks failed transitions with a stable failed step', () => {
    const machine = new DeploymentStateMachine();
    const request = {
      id: 'dep-8',
      status: DeploymentStatus.Ready,
      attemptCount: 0,
      currentStep: 'await-broadcast',
    } as DeploymentRequestEntity;

    expect(
      machine.transition(request, DeploymentStatus.Failed, 'record-failure', 'worker crashed'),
    ).toMatchObject({
      status: DeploymentStatus.Failed,
      currentStep: 'failed',
      attemptCount: 1,
    });
  });

  it('allows retries only while under the configured attempt budget', () => {
    const machine = new DeploymentStateMachine();

    expect(
      machine.canRetry({
        status: DeploymentStatus.Failed,
        attemptCount: 2,
      } as DeploymentRequestEntity, 4),
    ).toBe(true);

    expect(
      machine.canRetry({
        status: DeploymentStatus.Failed,
        attemptCount: 4,
      } as DeploymentRequestEntity, 4),
    ).toBe(false);
  });
});
