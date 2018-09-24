import { DeploymentWorker } from './deployment-worker';
import { DeploymentEnvironment } from './dto/create-deployment-request.dto';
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
      getRequestById: jest.fn().mockResolvedValue({
        environment: DeploymentEnvironment.Development,
        approvedAt: null,
        approvalExpiresAt: null,
      }),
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

  it('reports drain queue composition before processing starts', async () => {
    const deploymentService = {
      listRequests: jest.fn().mockResolvedValue([
        {
          id: 'dep-201',
          status: DeploymentStatus.Pending,
        },
        {
          id: 'dep-202',
          status: DeploymentStatus.Pending,
        },
        {
          id: 'dep-203',
          status: DeploymentStatus.Ready,
        },
      ]),
      getRequestById: jest.fn().mockImplementation((id: string) => {
        if (id === 'dep-202') {
          return Promise.resolve({
            environment: DeploymentEnvironment.Staging,
            approvedAt: null,
            approvalExpiresAt: new Date('2018-09-24T10:00:00-05:00'),
          });
        }

        return Promise.resolve({
          environment: DeploymentEnvironment.Development,
          approvedAt: null,
          approvalExpiresAt: null,
        });
      }),
    } as any;
    const worker = new DeploymentWorker(
      deploymentService,
      {
        prepareForBroadcast: jest.fn(),
        failDeployment: jest.fn(),
      } as any,
      {
        get: jest.fn().mockImplementation((key: string) => {
          if (key === 'runtime.workerConcurrency') {
            return 3;
          }

          return undefined;
        }),
      } as any,
    );

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-24T09:40:00-05:00').getTime());

    await expect(worker.inspectDrainQueue()).resolves.toEqual({
      requested: 3,
      accepted: 1,
      deferred: 1,
      skipped: 1,
      processedIds: ['dep-201'],
      deferredIds: ['dep-202'],
      skippedIds: ['dep-203'],
    });

    Date.now = realDateNow;
  });

  it('skips non-pending deployments', async () => {
    const worker = new DeploymentWorker(
      {
        listRequests: jest.fn(),
        getRequestById: jest.fn(),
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
      getRequestById: jest.fn().mockResolvedValue({
        environment: DeploymentEnvironment.Staging,
        approvedAt: new Date('2018-09-19T09:00:00-05:00'),
        approvalExpiresAt: new Date('2018-09-19T09:45:00-05:00'),
      }),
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
      getRequestById: jest.fn().mockResolvedValue({
        environment: DeploymentEnvironment.Development,
        approvedAt: null,
        approvalExpiresAt: null,
      }),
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
      getRequestById: jest.fn().mockResolvedValue({
        environment: DeploymentEnvironment.Development,
        approvedAt: null,
        approvalExpiresAt: null,
      }),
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

  it('defers staging deployments that are still waiting for approval', async () => {
    const deploymentService = {
      listRequests: jest.fn(),
      getRequestById: jest.fn().mockResolvedValue({
        id: 'dep-107',
        environment: DeploymentEnvironment.Staging,
        approvedAt: null,
        approvalExpiresAt: new Date('2018-09-19T10:30:00-05:00'),
      }),
    } as any;
    const orchestrator = {
      prepareForBroadcast: jest.fn(),
      failDeployment: jest.fn(),
    } as any;
    const worker = new DeploymentWorker(
      deploymentService,
      orchestrator,
      {
        get: jest.fn(),
      } as any,
    );

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-19T10:00:00-05:00').getTime());

    await expect(
      worker.processDeployment({
        id: 'dep-107',
        status: DeploymentStatus.Pending,
      }),
    ).resolves.toBe(false);
    expect(deploymentService.getRequestById).toHaveBeenCalledWith('dep-107');
    expect(orchestrator.prepareForBroadcast).not.toHaveBeenCalled();
    expect(orchestrator.failDeployment).not.toHaveBeenCalled();

    Date.now = realDateNow;
  });

  it('continues processing once a production deployment has been approved', async () => {
    const deploymentService = {
      listRequests: jest.fn(),
      getRequestById: jest.fn().mockResolvedValue({
        id: 'dep-108',
        environment: DeploymentEnvironment.Production,
        approvedAt: new Date('2018-09-19T15:00:00-05:00'),
        approvalExpiresAt: new Date('2018-09-19T15:20:00-05:00'),
      }),
    } as any;
    const orchestrator = {
      prepareForBroadcast: jest.fn().mockResolvedValue(undefined),
      failDeployment: jest.fn(),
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

    await expect(
      worker.processDeployment({
        id: 'dep-108',
        status: DeploymentStatus.Pending,
      }),
    ).resolves.toBe(true);
    expect(orchestrator.prepareForBroadcast).toHaveBeenCalledWith('dep-108');
  });

  it('lets expired approvals fall through to the normal failure path', async () => {
    const deploymentService = {
      listRequests: jest.fn(),
      getRequestById: jest.fn().mockResolvedValue({
        id: 'dep-109',
        environment: DeploymentEnvironment.Staging,
        approvedAt: null,
        approvalExpiresAt: new Date('2018-09-19T08:45:00-05:00'),
      }),
    } as any;
    const orchestrator = {
      prepareForBroadcast: jest.fn().mockRejectedValue(new Error('approval window expired')),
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

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-19T09:00:00-05:00').getTime());

    await expect(
      worker.processDeployment({
        id: 'dep-109',
        status: DeploymentStatus.Pending,
      }),
    ).resolves.toBe(false);
    expect(orchestrator.prepareForBroadcast).toHaveBeenCalledWith('dep-109');
    expect(orchestrator.failDeployment).toHaveBeenCalledWith(
      'dep-109',
      'approval window expired',
    );

    Date.now = realDateNow;
  });
});
