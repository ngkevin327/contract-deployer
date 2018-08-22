import { DeploymentOrchestrator } from './deployment-orchestrator';
import { DeploymentStatus } from './deployment-request.entity';

describe('DeploymentOrchestrator', () => {
  it('moves ready deployments into broadcasting before recording metadata', async () => {
    const service = {
      recordBroadcastProgress: jest.fn().mockResolvedValue({
        id: 'dep-44',
        status: DeploymentStatus.Broadcasting,
        currentStep: 'submitted-to-network',
      }),
    } as any;
    const auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as any;
    const coordinator = {
      markWorkerHeartbeat: jest.fn().mockResolvedValue(undefined),
    } as any;
    const orchestrator = new DeploymentOrchestrator(service, auditService, coordinator);

    await expect(orchestrator.recordBroadcast('dep-44', '0xbeef')).resolves.toMatchObject({
      status: DeploymentStatus.Broadcasting,
      currentStep: 'submitted-to-network',
    });
    expect(coordinator.markWorkerHeartbeat).toHaveBeenCalledWith('dep-44');
    expect(service.recordBroadcastProgress).toHaveBeenCalledWith('dep-44', '0xbeef');
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'dep-44',
      }),
      'deployment.broadcasted',
      expect.objectContaining({
        txHash: '0xbeef',
      }),
    );
  });

  it('records confirmation metadata before marking a deployment successful', async () => {
    const service = {
      beginConfirmation: jest.fn().mockResolvedValue({
        id: 'dep-55',
        status: DeploymentStatus.Confirming,
        currentStep: 'await-confirmation',
        metadata: {
          confirmationStartedAt: '2018-08-22T11:30:00.000Z',
        },
      }),
      updateMetadata: jest.fn().mockResolvedValue({
        id: 'dep-55',
        status: DeploymentStatus.Confirming,
      }),
      transitionStatus: jest.fn().mockResolvedValue({
        id: 'dep-55',
        status: DeploymentStatus.Succeeded,
        currentStep: 'confirmed-on-chain',
      }),
    } as any;
    const auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as any;
    const coordinator = {
      markWorkerHeartbeat: jest.fn().mockResolvedValue(undefined),
    } as any;
    const orchestrator = new DeploymentOrchestrator(service, auditService, coordinator);

    await expect(orchestrator.recordConfirmation('dep-55', 1234)).resolves.toMatchObject({
      status: DeploymentStatus.Succeeded,
    });
    expect(service.beginConfirmation).toHaveBeenCalledWith('dep-55', 1234);
    expect(service.updateMetadata).toHaveBeenCalledWith(
      'dep-55',
      expect.objectContaining({
        confirmedBlockNumber: 1234,
        phase: 'confirmed',
      }),
    );
    expect(service.transitionStatus).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'dep-55',
      }),
      DeploymentStatus.Confirming,
      DeploymentStatus.Succeeded,
      'confirmed-on-chain',
    );
    expect(auditService.record).toHaveBeenCalledTimes(2);
  });
});
