import { DeploymentStatus } from './deployment-request.entity';
import { StaleDeploymentRecovery } from './stale-deployment-recovery';

describe('StaleDeploymentRecovery', () => {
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
      releaseBroadcastWindow: jest.fn().mockResolvedValue(undefined),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      deploymentOrchestrator as any,
      coordinator as any,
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
      releaseBroadcastWindow: jest.fn(),
    };
    const recovery = new StaleDeploymentRecovery(
      deploymentService as any,
      deploymentOrchestrator as any,
      coordinator as any,
    );

    await expect(recovery.recover('dep-89')).resolves.toMatchObject({
      status: DeploymentStatus.Broadcasting,
    });
    expect(deploymentOrchestrator.failDeployment).not.toHaveBeenCalled();
  });
});
