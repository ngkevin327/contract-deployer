import { DeploymentStatus } from './deployment-request.entity';
import { StaleDeploymentRecovery } from './stale-deployment-recovery';

describe('StaleDeploymentRecovery', () => {
  const configService = {
    get: jest.fn().mockImplementation((key: string) => {
      if (key === 'runtime.staleValidationThresholdMs') {
        return 60000;
      }

      if (key === 'runtime.staleReadyThresholdMs') {
        return 90000;
      }

      if (key === 'runtime.staleBroadcastThresholdMs') {
        return 180000;
      }

      return undefined;
    }),
  };

  it('fails stale ready deployments when the heartbeat expires', async () => {
    const deploymentService = {
      getRequestById: jest.fn().mockResolvedValue({
        id: 'dep-88',
        status: DeploymentStatus.Ready,
      }),
    };
    const deploymentOrchestrator = {
      failDeployment: jest.fn().mockResolvedValue({
        id: 'dep-88',
        status: DeploymentStatus.Failed,
      }),
    };
    const coordinator = {
      readBroadcastHeartbeat: jest.fn().mockResolvedValue(null),
      snapshot: jest.fn().mockResolvedValue({}),
      releaseBroadcastWindow: jest.fn().mockResolvedValue(undefined),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      deploymentOrchestrator as any,
      coordinator as any,
      configService as any,
    );

    await expect(recovery.recover('dep-88')).resolves.toMatchObject({
      status: DeploymentStatus.Failed,
    });
    expect(coordinator.releaseBroadcastWindow).toHaveBeenCalledWith('dep-88');
  });

  it('keeps active deployments untouched when the heartbeat is fresh', async () => {
    const deploymentService = {
      getRequestById: jest.fn().mockResolvedValue({
        id: 'dep-89',
        status: DeploymentStatus.Broadcasting,
      }),
    };
    const deploymentOrchestrator = {
      failDeployment: jest.fn(),
    };
    const coordinator = {
      readBroadcastHeartbeat: jest.fn().mockResolvedValue(Date.now()),
      snapshot: jest.fn().mockResolvedValue({ phase: 'broadcasting' }),
      releaseBroadcastWindow: jest.fn(),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      deploymentOrchestrator as any,
      coordinator as any,
      configService as any,
    );

    await expect(recovery.recover('dep-89')).resolves.toMatchObject({
      status: DeploymentStatus.Broadcasting,
    });
    expect(deploymentOrchestrator.failDeployment).not.toHaveBeenCalled();
  });

  it('keeps ready deployments alive while a worker has only claimed the broadcast window', async () => {
    const deploymentService = {
      getRequestById: jest.fn().mockResolvedValue({
        id: 'dep-90',
        status: DeploymentStatus.Ready,
      }),
    };
    const deploymentOrchestrator = {
      failDeployment: jest.fn(),
    };
    const coordinator = {
      readBroadcastHeartbeat: jest.fn().mockResolvedValue(null),
      snapshot: jest.fn().mockResolvedValue({ phase: 'claimed' }),
      releaseBroadcastWindow: jest.fn(),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      deploymentOrchestrator as any,
      coordinator as any,
      configService as any,
    );

    await expect(recovery.recover('dep-90')).resolves.toMatchObject({
      status: DeploymentStatus.Ready,
    });
    expect(coordinator.releaseBroadcastWindow).not.toHaveBeenCalled();
    expect(deploymentOrchestrator.failDeployment).not.toHaveBeenCalled();
  });

  it('fails ready deployments after a stale claim heartbeat finally expires', async () => {
    const deploymentService = {
      getRequestById: jest.fn().mockResolvedValue({
        id: 'dep-90b',
        status: DeploymentStatus.Ready,
      }),
    };
    const deploymentOrchestrator = {
      failDeployment: jest.fn().mockResolvedValue({
        id: 'dep-90b',
        status: DeploymentStatus.Failed,
        failureReason: 'stale ready claim heartbeat exceeded 90000ms recovery threshold',
      }),
    };
    const coordinator = {
      readBroadcastHeartbeat: jest.fn().mockResolvedValue(Date.now() - 120000),
      snapshot: jest.fn().mockResolvedValue({ phase: 'claimed' }),
      releaseBroadcastWindow: jest.fn().mockResolvedValue(undefined),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      deploymentOrchestrator as any,
      coordinator as any,
      configService as any,
    );

    await expect(recovery.recover('dep-90b')).resolves.toMatchObject({
      status: DeploymentStatus.Failed,
    });
    expect(deploymentOrchestrator.failDeployment).toHaveBeenCalledWith(
      'dep-90b',
      'stale ready claim heartbeat exceeded 90000ms recovery threshold',
    );
  });

  it('allows a recent confirmation snapshot to suppress stale broadcast recovery', async () => {
    const deploymentService = {
      getRequestById: jest.fn().mockResolvedValue({
        id: 'dep-91',
        status: DeploymentStatus.Broadcasting,
      }),
    };
    const deploymentOrchestrator = {
      failDeployment: jest.fn(),
    };
    const coordinator = {
      readBroadcastHeartbeat: jest.fn().mockResolvedValue(null),
      snapshot: jest.fn().mockResolvedValue({
        phase: 'confirmed',
        confirmedAt: Date.now() - 5000,
      }),
      releaseBroadcastWindow: jest.fn(),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      deploymentOrchestrator as any,
      coordinator as any,
      configService as any,
    );

    await expect(recovery.recover('dep-91')).resolves.toMatchObject({
      status: DeploymentStatus.Broadcasting,
    });
    expect(deploymentOrchestrator.failDeployment).not.toHaveBeenCalled();
  });

  it('keeps broadcasts active when the network submit snapshot is still fresh', async () => {
    const deploymentService = {
      getRequestById: jest.fn().mockResolvedValue({
        id: 'dep-92',
        status: DeploymentStatus.Broadcasting,
      }),
    };
    const deploymentOrchestrator = {
      failDeployment: jest.fn(),
    };
    const coordinator = {
      readBroadcastHeartbeat: jest.fn().mockResolvedValue(null),
      snapshot: jest.fn().mockResolvedValue({
        phase: 'broadcasting',
        broadcastedAt: Date.now() - 30000,
      }),
      releaseBroadcastWindow: jest.fn(),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      deploymentOrchestrator as any,
      coordinator as any,
      configService as any,
    );

    await expect(recovery.recover('dep-92')).resolves.toMatchObject({
      status: DeploymentStatus.Broadcasting,
    });
    expect(deploymentOrchestrator.failDeployment).not.toHaveBeenCalled();
  });

  it('lists recovery candidates for active deployments', async () => {
    const deploymentService = {
      getRequestById: jest.fn(),
      listRequests: jest.fn().mockResolvedValue([
        {
          id: 'dep-93',
          status: DeploymentStatus.Ready,
          currentStep: 'await-broadcast',
        },
        {
          id: 'dep-94',
          status: DeploymentStatus.Succeeded,
          currentStep: 'confirmed-on-chain',
        },
      ]),
    };
    const coordinator = {
      readBroadcastHeartbeat: jest.fn().mockResolvedValue(null),
      snapshot: jest.fn().mockResolvedValue({ phase: 'ready' }),
      releaseBroadcastWindow: jest.fn(),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      {
        failDeployment: jest.fn(),
      } as any,
      coordinator as any,
      configService as any,
    );

    await expect(recovery.listCandidates(10)).resolves.toEqual([
      expect.objectContaining({
        deploymentId: 'dep-93',
        snapshotPhase: 'ready',
        shouldRecover: true,
        severity: 'critical',
        signalSource: 'snapshot',
      }),
    ]);
    expect(deploymentService.listRequests).toHaveBeenCalledWith({
      includeFailures: true,
      limit: 10,
    });
  });

  it('keeps recovery candidates healthy when snapshot activity is newer than the heartbeat', async () => {
    const deploymentService = {
      getRequestById: jest.fn(),
      listRequests: jest.fn().mockResolvedValue([
        {
          id: 'dep-95',
          status: DeploymentStatus.Broadcasting,
          currentStep: 'submitted-to-network',
        },
      ]),
    };
    const coordinator = {
      readBroadcastHeartbeat: jest.fn().mockResolvedValue(Date.now() - 200000),
      snapshot: jest.fn().mockResolvedValue({
        phase: 'broadcasting',
        broadcastedAt: Date.now() - 20000,
      }),
      releaseBroadcastWindow: jest.fn(),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      {
        failDeployment: jest.fn(),
      } as any,
      coordinator as any,
      configService as any,
    );

    await expect(recovery.listCandidates(10)).resolves.toEqual([
      expect.objectContaining({
        deploymentId: 'dep-95',
        shouldRecover: false,
        severity: 'healthy',
        signalSource: 'snapshot',
      }),
    ]);
  });

  it('summarizes candidate severity after listing active deployments', async () => {
    const deploymentService = {
      getRequestById: jest.fn(),
      listRequests: jest.fn().mockResolvedValue([
        {
          id: 'dep-96',
          status: DeploymentStatus.Broadcasting,
          currentStep: 'submitted-to-network',
        },
        {
          id: 'dep-97',
          status: DeploymentStatus.Ready,
          currentStep: 'await-broadcast',
        },
      ]),
    };
    const coordinator = {
      readBroadcastHeartbeat: jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(Date.now() - 1000),
      snapshot: jest
        .fn()
        .mockResolvedValueOnce({ phase: 'broadcasting', broadcastedAt: Date.now() - 400000 })
        .mockResolvedValueOnce({ phase: 'ready' }),
      releaseBroadcastWindow: jest.fn(),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      {
        failDeployment: jest.fn(),
      } as any,
      coordinator as any,
      configService as any,
    );

    await expect(recovery.summarizeCandidates(10)).resolves.toEqual({
      totalCandidates: 2,
      candidatesNeedingRecovery: 1,
      criticalCandidates: 1,
      snapshotDrivenCandidates: 1,
      immediateRecoveryCandidates: 1,
      bySeverity: [
        expect.objectContaining({
          severity: 'critical',
          candidateCount: 1,
        }),
        expect.objectContaining({
          severity: 'healthy',
          candidateCount: 1,
        }),
      ],
      byUrgency: [
        expect.objectContaining({
          urgency: 'monitor',
        }),
        expect.objectContaining({
          urgency: 'recover-now',
        }),
      ],
      byStatus: [
        expect.objectContaining({
          status: DeploymentStatus.Broadcasting,
          candidatesNeedingRecovery: 1,
        }),
        expect.objectContaining({
          status: DeploymentStatus.Ready,
          candidatesNeedingRecovery: 0,
        }),
      ],
    });
  });
});
