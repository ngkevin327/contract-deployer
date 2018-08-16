import { DeploymentOrchestrator } from './deployment-orchestrator';
import { DeploymentStatus } from './deployment-request.entity';

describe('DeploymentOrchestrator', () => {
  it('records confirmation metadata before marking a deployment successful', async () => {
    const service = {
      updateMetadata: jest.fn().mockResolvedValue({ id: 'dep-55' }),
      transitionStatus: jest.fn().mockResolvedValue({ id: 'dep-55', status: DeploymentStatus.Succeeded }),
    } as any;
    const orchestrator = new DeploymentOrchestrator(service);

    await expect(orchestrator.recordConfirmation('dep-55', 1234)).resolves.toMatchObject({
      status: DeploymentStatus.Succeeded,
    });
    expect(service.updateMetadata).toHaveBeenCalled();
    expect(service.transitionStatus).toHaveBeenCalledWith(
      { id: 'dep-55' },
      DeploymentStatus.Confirming,
      DeploymentStatus.Succeeded,
      'confirmed-on-chain',
    );
  });
});
