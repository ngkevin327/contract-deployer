import { DeploymentController } from './deployment.controller';

describe('DeploymentController', () => {
  it('normalizes list query flags before delegating to the service', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn().mockResolvedValue([]),
      listSummaries: jest.fn().mockResolvedValue([]),
      approveRequest: jest.fn(),
    } as any;
    const orchestrator = {
      prepareForBroadcast: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      {
        listRecent: jest.fn(),
      } as any,
      orchestrator,
    );

    await controller.list({
      requestedBy: 'release-operator',
      includeFailures: 'true' as any,
      limit: '25' as any,
    });

    expect(deploymentService.listRequests).toHaveBeenCalledWith({
      requestedBy: 'release-operator',
      includeFailures: true,
      limit: 25,
    });
  });

  it('forwards approval overrides to the deployment service', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      approveRequest: jest.fn().mockResolvedValue({
        id: 'dep-77',
      }),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      {
        listRecent: jest.fn(),
      } as any,
      {
        prepareForBroadcast: jest.fn(),
      } as any,
    );

    await expect(
      controller.approve(
        'dep-77',
        'release-manager',
        'vpn outage required override approval',
      ),
    ).resolves.toMatchObject({
      id: 'dep-77',
    });
    expect(deploymentService.approveRequest).toHaveBeenCalledWith(
      'dep-77',
      'release-manager',
      'vpn outage required override approval',
    );
  });

  it('returns recent audit events for a deployment', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      approveRequest: jest.fn(),
    } as any;
    const auditService = {
      listRecent: jest.fn().mockResolvedValue([
        {
          id: 'audit-1',
          eventType: 'deployment.ready',
        },
      ]),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      auditService,
      {
        prepareForBroadcast: jest.fn(),
      } as any,
    );

    await expect(controller.audit('dep-88', '50')).resolves.toEqual([
      {
        id: 'audit-1',
        eventType: 'deployment.ready',
      },
    ]);
    expect(auditService.listRecent).toHaveBeenCalledWith('dep-88', 50);
  });

  it('returns deployment summaries with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn().mockResolvedValue([
        {
          id: 'dep-90',
          status: 'ready',
          gasBudgetSource: 'manual-override',
        },
      ]),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      {
        listRecent: jest.fn(),
      } as any,
      {
        prepareForBroadcast: jest.fn(),
      } as any,
    );

    await expect(
      controller.listSummaries({
        environment: 'staging' as any,
        includeFailures: 'false' as any,
        limit: '10' as any,
      }),
    ).resolves.toEqual([
      {
        id: 'dep-90',
        status: 'ready',
        gasBudgetSource: 'manual-override',
      },
    ]);
    expect(deploymentService.listSummaries).toHaveBeenCalledWith({
      environment: 'staging',
      includeFailures: false,
      limit: 10,
    });
  });

  it('keeps gas override annotations in deployment summaries', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn().mockResolvedValue([
        {
          id: 'dep-91',
          status: 'pending',
          gasBudgetSource: 'network-default',
          requestedGasPrice: null,
        },
      ]),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
    );

    await expect(controller.listSummaries({} as any)).resolves.toEqual([
      {
        id: 'dep-91',
        status: 'pending',
        gasBudgetSource: 'network-default',
        requestedGasPrice: null,
      },
    ]);
  });

  it('returns the deployment health snapshot', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn().mockResolvedValue({
        deploymentId: 'dep-99',
        snapshotPhase: 'broadcasting',
      }),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      {
        listRecent: jest.fn(),
      } as any,
      {
        prepareForBroadcast: jest.fn(),
      } as any,
    );

    await expect(controller.health('dep-99')).resolves.toEqual({
      deploymentId: 'dep-99',
      snapshotPhase: 'broadcasting',
    });
    expect(deploymentService.getHealth).toHaveBeenCalledWith('dep-99');
  });

  it('returns the nonce lease for a deployment', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn().mockResolvedValue({
        deploymentId: 'dep-100',
        nonce: 12,
      }),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
    );

    await expect(controller.nonceLease('dep-100')).resolves.toEqual({
      deploymentId: 'dep-100',
      nonce: 12,
    });
    expect(deploymentService.getNonceLease).toHaveBeenCalledWith('dep-100');
  });

  it('lists nonce leases with filter normalization', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn().mockResolvedValue([]),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
    );

    await controller.listNonceLeases('0xabc', 'rinkeby', '15');

    expect(deploymentService.listNonceLeases).toHaveBeenCalledWith('0xabc', 'rinkeby', 15);
  });

  it('passes through an omitted nonce lease filter set', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn().mockResolvedValue([]),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
    );

    await controller.listNonceLeases(undefined, undefined, undefined);

    expect(deploymentService.listNonceLeases).toHaveBeenCalledWith(undefined, undefined, undefined);
  });
});
