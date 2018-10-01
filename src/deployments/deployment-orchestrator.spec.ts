import { DeploymentOrchestrator } from './deployment-orchestrator';
import { DeploymentStatus } from './deployment-request.entity';

describe('DeploymentOrchestrator', () => {
  it('records ready snapshots before auditing prepared deployments', async () => {
    const service = {
      markReady: jest.fn().mockResolvedValue({
        id: 'dep-33',
        currentStep: 'await-broadcast',
        signerKeyId: 'kms-key-1',
        metadata: {
          nonceLeaseId: 'lease-1',
          reservedNonce: 4,
        },
      }),
    } as any;
    const auditService = {
      record: jest.fn().mockResolvedValue(undefined),
    } as any;
    const coordinator = {
      markReadyForBroadcast: jest.fn().mockResolvedValue(undefined),
    } as any;
    const orchestrator = new DeploymentOrchestrator(service, auditService, coordinator);

    await expect(orchestrator.prepareForBroadcast('dep-33')).resolves.toMatchObject({
      id: 'dep-33',
      currentStep: 'await-broadcast',
    });
    expect(coordinator.markReadyForBroadcast).toHaveBeenCalledWith('dep-33', 'lease-1', 4);
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'dep-33' }),
      'deployment.ready',
      expect.objectContaining({
        signerKeyId: 'kms-key-1',
      }),
    );
  });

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
      markBroadcastStarted: jest.fn().mockResolvedValue(undefined),
    } as any;
    const orchestrator = new DeploymentOrchestrator(service, auditService, coordinator);

    await expect(orchestrator.recordBroadcast('dep-44', '0xbeef')).resolves.toMatchObject({
      status: DeploymentStatus.Broadcasting,
      currentStep: 'submitted-to-network',
    });
    expect(coordinator.markWorkerHeartbeat).toHaveBeenCalledWith('dep-44');
    expect(coordinator.markBroadcastStarted).toHaveBeenCalledWith('dep-44', '0xbeef');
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
      markConfirmationSeen: jest.fn().mockResolvedValue(undefined),
    } as any;
    const orchestrator = new DeploymentOrchestrator(service, auditService, coordinator);

    await expect(orchestrator.recordConfirmation('dep-55', 1234)).resolves.toMatchObject({
      status: DeploymentStatus.Succeeded,
    });
    expect(coordinator.markConfirmationSeen).toHaveBeenCalledWith('dep-55', 1234);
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
    expect(auditService.record).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: 'dep-55',
      }),
      'deployment.succeeded',
      expect.objectContaining({
        blockNumber: 1234,
        finalPhase: 'unknown',
        releaseId: null,
      }),
    );
  });
});
