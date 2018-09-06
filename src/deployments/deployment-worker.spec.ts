import { DeploymentWorker } from './deployment-worker';
import { DeploymentStatus } from './deployment-request.entity';

describe('DeploymentWorker', () => {
  it('drains pending deployments up to configured concurrency', async () => {
    const deploymentService = {
      listRequests: jest.fn().mockResolvedValue([
        {
          id: 'dep-101',
          status: DeploymentStatus.Pending,
        },
        {
          id: 'dep-102',
          status: DeploymentStatus.Pending,
        },
      ]),
    } as any;
    const orchestrator = {
      prepareForBroadcast: jest.fn().mockResolvedValue(undefined),
      failDeployment: jest.fn().mockResolvedValue(undefined),
    } as any;
    const configService = {
      get: jest.fn().mockImplementation((key: string) => {
        if (key === 'runtime.workerConcurrency') {
          return 2;
        }

        if (key === 'runtime.workerRetryLimit') {
          return 2;
        }

        if (key === 'runtime.workerRetryDelayMs') {
          return 1;
        }

        return undefined;
      }),
    } as any;
    const worker = new DeploymentWorker(deploymentService, orchestrator, configService);

    await expect(worker.drainPendingQueue()).resolves.toBe(2);
    expect(deploymentService.listRequests).toHaveBeenCalledWith({
      status: DeploymentStatus.Pending,
      includeFailures: true,
      limit: 2,
    });
    expect(orchestrator.prepareForBroadcast).toHaveBeenCalledTimes(2);
  });

  it('skips non-pending deployments', async () => {
    const worker = new DeploymentWorker(
      {
        listRequests: jest.fn(),
      } as any,
      {
        prepareForBroadcast: jest.fn(),
        failDeployment: jest.fn(),
      } as any,
      {
        get: jest.fn(),
      } as any,
    );

    await expect(
      worker.processDeployment({
        id: 'dep-103',
        status: DeploymentStatus.Ready,
      }),
    ).resolves.toBe(false);
  });

  it('marks deployments failed when preparation raises an error', async () => {
    const deploymentService = {
      listRequests: jest.fn(),
    } as any;
    const orchestrator = {
      prepareForBroadcast: jest.fn().mockRejectedValue(new Error('approval still pending')),
      failDeployment: jest.fn().mockResolvedValue(undefined),
    } as any;
    const worker = new DeploymentWorker(
      deploymentService,
      orchestrator,
      {
        get: jest.fn().mockImplementation((key: string) => {
          if (key === 'runtime.workerRetryLimit') {
            return 2;
          }

          if (key === 'runtime.workerRetryDelayMs') {
            return 1;
          }

          return undefined;
        }),
      } as any,
    );

    await expect(
      worker.processDeployment({
        id: 'dep-104',
        status: DeploymentStatus.Pending,
      }),
    ).resolves.toBe(false);
    expect(orchestrator.failDeployment).toHaveBeenCalledWith(
      'dep-104',
      'approval still pending',
    );
  });

  it('retries transient prepare failures before succeeding', async () => {
    jest.useFakeTimers();

    const deploymentService = {
      listRequests: jest.fn(),
    } as any;
    const orchestrator = {
      prepareForBroadcast: jest.fn()
        .mockRejectedValueOnce(new Error('redis timeout'))
        .mockResolvedValue(undefined),
      failDeployment: jest.fn().mockResolvedValue(undefined),
    } as any;
    const worker = new DeploymentWorker(
      deploymentService,
      orchestrator,
      {
        get: jest.fn().mockImplementation((key: string) => {
          if (key === 'runtime.workerRetryLimit') {
            return 2;
          }

          if (key === 'runtime.workerRetryDelayMs') {
            return 5;
          }

          return undefined;
        }),
      } as any,
    );

    const processing = worker.processDeployment({
      id: 'dep-105',
      status: DeploymentStatus.Pending,
    });
    jest.advanceTimersByTime(5);

    await expect(processing).resolves.toBe(true);
    expect(orchestrator.prepareForBroadcast).toHaveBeenCalledTimes(2);
    expect(orchestrator.failDeployment).not.toHaveBeenCalled();

    jest.useRealTimers();
  });

  it('does not process the same deployment twice at the same time', async () => {
    jest.useFakeTimers();

    const deploymentService = {
      listRequests: jest.fn(),
    } as any;
    let releasePrepare!: () => void;
    const orchestrator = {
      prepareForBroadcast: jest.fn().mockReturnValue(
        new Promise<void>((resolve) => {
          releasePrepare = resolve;
        }),
      ),
      failDeployment: jest.fn().mockResolvedValue(undefined),
    } as any;
    const worker = new DeploymentWorker(
      deploymentService,
      orchestrator,
      {
        get: jest.fn().mockImplementation((key: string) => {
          if (key === 'runtime.workerRetryLimit') {
            return 1;
          }

          if (key === 'runtime.workerRetryDelayMs') {
            return 1;
          }

          return undefined;
        }),
      } as any,
    );

    const first = worker.processDeployment({
      id: 'dep-106',
      status: DeploymentStatus.Pending,
    });
    const second = worker.processDeployment({
      id: 'dep-106',
      status: DeploymentStatus.Pending,
    });

    await expect(second).resolves.toBe(false);
    releasePrepare();
    await expect(first).resolves.toBe(true);
    expect(orchestrator.prepareForBroadcast).toHaveBeenCalledTimes(1);

    jest.useRealTimers();
  });
});
