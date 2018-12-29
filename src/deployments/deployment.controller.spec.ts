import { DeploymentController } from './deployment.controller';

describe('DeploymentController', () => {
  const buildRecovery = () => ({
    listCandidates: jest.fn(),
  });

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
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await controller.list({
      requestedBy: 'release-operator',
      approvalStatus: ' Approved ' as any,
      approvedWithOverride: 'true' as any,
      failureCategory: ' RPC ' as any,
      failureOperatorAction: ' Inspect-Rpc ' as any,
      signerKeyId: ' alias/deployments-production-mainnet ' as any,
      includeFailures: 'true' as any,
      limit: '25' as any,
    });

    expect(deploymentService.listRequests).toHaveBeenCalledWith({
      requestedBy: 'release-operator',
      approvalStatus: 'approved',
      approvedWithOverride: true,
      failureCategory: 'rpc',
      failureOperatorAction: 'inspect-rpc',
      signerKeyId: 'alias/deployments-production-mainnet',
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
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.approve('dep-77', 'release-manager', 'vpn outage required override approval'),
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
    const auditService = {
      listRecent: jest.fn().mockResolvedValue([
        {
          id: 'audit-1',
          eventType: 'deployment.ready',
        },
      ]),
    } as any;
    const controller = new DeploymentController(
      {
        createRequest: jest.fn(),
        getRequestById: jest.fn(),
        getHealth: jest.fn(),
        getNonceLease: jest.fn(),
        listNonceLeases: jest.fn(),
        listRequests: jest.fn(),
        listSummaries: jest.fn(),
        approveRequest: jest.fn(),
      } as any,
      auditService,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(controller.audit('dep-88', '50')).resolves.toEqual([
      {
        id: 'audit-1',
        eventType: 'deployment.ready',
      },
    ]);
    expect(auditService.listRecent).toHaveBeenCalledWith('dep-88', 50);
  });

  it('returns timeline events for a deployment', async () => {
    const auditService = {
      listRecent: jest.fn(),
      listTimeline: jest.fn().mockResolvedValue([
        {
          id: 'audit-3',
          summary: 'ready / await-broadcast',
        },
      ]),
    } as any;
    const controller = new DeploymentController(
      {
        createRequest: jest.fn(),
        getRequestById: jest.fn(),
        getHealth: jest.fn(),
        getNonceLease: jest.fn(),
        listNonceLeases: jest.fn(),
        listRequests: jest.fn(),
        listSummaries: jest.fn(),
        approveRequest: jest.fn(),
      } as any,
      auditService,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(controller.timeline('dep-88', '20')).resolves.toEqual([
      {
        id: 'audit-3',
        summary: 'ready / await-broadcast',
      },
    ]);
    expect(auditService.listTimeline).toHaveBeenCalledWith('dep-88', 20);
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
          failureCategory: null,
          failureOperatorAction: null,
        },
      ]),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.listSummaries({
        environment: 'staging' as any,
        approvalStatus: 'PENDING' as any,
        approvedWithOverride: 'false' as any,
        failureCategory: 'Nonce' as any,
        failureOperatorAction: 'Review-Nonce' as any,
        signerKeyId: 'alias/deployments-staging-rinkeby' as any,
        includeFailures: 'false' as any,
        limit: '10' as any,
      }),
    ).resolves.toEqual([
      {
        id: 'dep-90',
        status: 'ready',
        gasBudgetSource: 'manual-override',
        failureCategory: null,
        failureOperatorAction: null,
      },
    ]);
    expect(deploymentService.listSummaries).toHaveBeenCalledWith({
      environment: 'staging',
      approvalStatus: 'pending',
      approvedWithOverride: false,
      failureCategory: 'nonce',
      failureOperatorAction: 'review-nonce',
      signerKeyId: 'alias/deployments-staging-rinkeby',
      includeFailures: false,
      limit: 10,
    });
  });

  it('defaults includeFailures to false when the list flag is omitted', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn().mockResolvedValue([]),
      listSummaries: jest.fn(),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await controller.list({
      environment: 'staging' as any,
    });

    expect(deploymentService.listRequests).toHaveBeenCalledWith({
      environment: 'staging',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns a deployment status rollup with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getStatusRollup: jest.fn().mockResolvedValue({
        total: 3,
        failed: 1,
        awaitingApproval: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.summaryRollup({
        environment: 'production' as any,
        approvalStatus: ' Approved ' as any,
        failureCategory: 'RPC' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      total: 3,
      failed: 1,
      awaitingApproval: 1,
    });
    expect(deploymentService.getStatusRollup).toHaveBeenCalledWith({
      environment: 'production',
      approvalStatus: 'approved',
      failureCategory: 'rpc',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns a deployment failure rollup with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getFailureRollup: jest.fn().mockResolvedValue({
        totalFailures: 2,
        retryableFailures: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.failureRollup({
        environment: 'staging' as any,
        failureCategory: 'RPC' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      totalFailures: 2,
      retryableFailures: 1,
    });
    expect(deploymentService.getFailureRollup).toHaveBeenCalledWith({
      environment: 'staging',
      failureCategory: 'rpc',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns an approval overview with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getApprovalOverview: jest.fn().mockResolvedValue({
        totalManualApprovals: 3,
        pendingApprovals: 2,
        approvedWithOverride: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.approvalOverview({
        environment: 'production' as any,
        approvalStatus: 'PENDING' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      totalManualApprovals: 3,
      pendingApprovals: 2,
      approvedWithOverride: 1,
    });
    expect(deploymentService.getApprovalOverview).toHaveBeenCalledWith({
      environment: 'production',
      approvalStatus: 'pending',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns approval wait metrics with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getApprovalWaitSummary: jest.fn().mockResolvedValue({
        totalRequests: 2,
        pendingRequests: 1,
        averageWaitMinutes: 17,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.approvalWait({
        environment: 'production' as any,
        approvalStatus: 'PENDING' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      totalRequests: 2,
      pendingRequests: 1,
      averageWaitMinutes: 17,
    });
    expect(deploymentService.getApprovalWaitSummary).toHaveBeenCalledWith({
      environment: 'production',
      approvalStatus: 'pending',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns nonce pressure with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getNoncePressure: jest.fn().mockResolvedValue({
        activeReservations: 2,
        blockedReadyDeployments: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.noncePressure({
        environment: 'production' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      activeReservations: 2,
      blockedReadyDeployments: 1,
    });
    expect(deploymentService.getNoncePressure).toHaveBeenCalledWith({
      environment: 'production',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns signer summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getSignerSummary: jest.fn().mockResolvedValue({
        totalSignedDeployments: 2,
        deploymentsWithFingerprint: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.signerSummary({
        environment: 'production' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      totalSignedDeployments: 2,
      deploymentsWithFingerprint: 1,
    });
    expect(deploymentService.getSignerSummary).toHaveBeenCalledWith({
      environment: 'production',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns digest coverage with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getDigestCoverage: jest.fn().mockResolvedValue({
        totalSignedDeployments: 2,
        withDigestFingerprint: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.digestCoverage({
        environment: 'production' as any,
        signerKeyId: 'alias/deployments-production-mainnet' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      totalSignedDeployments: 2,
      withDigestFingerprint: 1,
    });
    expect(deploymentService.getDigestCoverage).toHaveBeenCalledWith({
      environment: 'production',
      signerKeyId: 'alias/deployments-production-mainnet',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns release activity summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getReleaseActivitySummary: jest.fn().mockResolvedValue({
        totalReleases: 2,
        releasesWithFailures: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.releaseActivity({
        environment: 'staging' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      totalReleases: 2,
      releasesWithFailures: 1,
    });
    expect(deploymentService.getReleaseActivitySummary).toHaveBeenCalledWith({
      environment: 'staging',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns environment activity summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getEnvironmentActivitySummary: jest.fn().mockResolvedValue({
        environments: [
          {
            environment: 'production',
            deploymentCount: 2,
          },
        ],
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.environmentActivity({
        failureCategory: 'RPC' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      environments: [
        {
          environment: 'production',
          deploymentCount: 2,
        },
      ],
    });
    expect(deploymentService.getEnvironmentActivitySummary).toHaveBeenCalledWith({
      failureCategory: 'rpc',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns network activity summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getNetworkActivitySummary: jest.fn().mockResolvedValue({
        networks: [
          {
            network: 'mainnet',
            deploymentCount: 2,
          },
        ],
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.networkActivity({
        environment: 'production' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      networks: [
        {
          network: 'mainnet',
          deploymentCount: 2,
        },
      ],
    });
    expect(deploymentService.getNetworkActivitySummary).toHaveBeenCalledWith({
      environment: 'production',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns requester activity summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getRequesterActivitySummary: jest.fn().mockResolvedValue({
        requesters: [
          {
            requestedBy: 'platform-release',
            deploymentCount: 2,
          },
        ],
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.requesterActivity({
        failureCategory: 'RPC' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      requesters: [
        {
          requestedBy: 'platform-release',
          deploymentCount: 2,
        },
      ],
    });
    expect(deploymentService.getRequesterActivitySummary).toHaveBeenCalledWith({
      failureCategory: 'rpc',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns retry pressure with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getRetryPressureSummary: jest.fn().mockResolvedValue({
        totalFailedDeployments: 3,
        retryableFailures: 2,
        exhaustedFailures: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.retryPressure({
        environment: 'production' as any,
        failureCategory: 'RPC' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      totalFailedDeployments: 3,
      retryableFailures: 2,
      exhaustedFailures: 1,
    });
    expect(deploymentService.getRetryPressureSummary).toHaveBeenCalledWith({
      environment: 'production',
      failureCategory: 'rpc',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns rollback readiness with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getRollbackReadinessSummary: jest.fn().mockResolvedValue({
        deploymentsWithRollbackPlan: 2,
        activeRollbackRisk: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.rollbackReadiness({
        environment: 'staging' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      deploymentsWithRollbackPlan: 2,
      activeRollbackRisk: 1,
    });
    expect(deploymentService.getRollbackReadinessSummary).toHaveBeenCalledWith({
      environment: 'staging',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns broadcast latency with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getBroadcastLatencySummary: jest.fn().mockResolvedValue({
        totalBroadcastedDeployments: 2,
        averageQueueMinutes: 12,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.broadcastLatency({
        network: 'mainnet' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      totalBroadcastedDeployments: 2,
      averageQueueMinutes: 12,
    });
    expect(deploymentService.getBroadcastLatencySummary).toHaveBeenCalledWith({
      network: 'mainnet',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns confirmation latency with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getConfirmationLatencySummary: jest.fn().mockResolvedValue({
        totalConfirmedDeployments: 2,
        averageConfirmationMinutes: 9,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.confirmationLatency({
        environment: 'production' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      totalConfirmedDeployments: 2,
      averageConfirmationMinutes: 9,
    });
    expect(deploymentService.getConfirmationLatencySummary).toHaveBeenCalledWith({
      environment: 'production',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns completion signal summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      getCompletionSignalSummary: jest.fn().mockResolvedValue({
        totalCompletions: 3,
        confirmedCompletions: 2,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(
      controller.completionSignals({
        signerKeyId: 'alias/deployments-production-mainnet' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      totalCompletions: 3,
      confirmedCompletions: 2,
    });
    expect(deploymentService.getCompletionSignalSummary).toHaveBeenCalledWith({
      signerKeyId: 'alias/deployments-production-mainnet',
      includeFailures: false,
      limit: undefined,
    });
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
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(controller.health('dep-99')).resolves.toEqual({
      deploymentId: 'dep-99',
      snapshotPhase: 'broadcasting',
    });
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
      buildRecovery() as any,
    );

    await expect(controller.nonceLease('dep-100')).resolves.toEqual({
      deploymentId: 'dep-100',
      nonce: 12,
    });
  });

  it('returns retry review details for a deployment', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      getRetryReview: jest.fn().mockResolvedValue({
        deploymentId: 'dep-101',
        retryAllowed: true,
        failureCategory: 'rpc',
        operatorAction: 'inspect-rpc',
      }),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn(), listTimeline: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(controller.retryReview('dep-101')).resolves.toEqual({
      deploymentId: 'dep-101',
      retryAllowed: true,
      failureCategory: 'rpc',
      operatorAction: 'inspect-rpc',
    });
    expect(deploymentService.getRetryReview).toHaveBeenCalledWith('dep-101');
  });

  it('returns approval details for a deployment', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      getRetryReview: jest.fn(),
      getApprovalSnapshot: jest.fn().mockResolvedValue({
        deploymentId: 'dep-approval-1',
        approvalStatus: 'pending',
        canPrepare: false,
      }),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listSummaries: jest.fn(),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn(), listTimeline: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(controller.approval('dep-approval-1')).resolves.toEqual({
      deploymentId: 'dep-approval-1',
      approvalStatus: 'pending',
      canPrepare: false,
    });
    expect(deploymentService.getApprovalSnapshot).toHaveBeenCalledWith('dep-approval-1');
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
      buildRecovery() as any,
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
      buildRecovery() as any,
    );

    await controller.listNonceLeases(undefined, undefined, undefined);

    expect(deploymentService.listNonceLeases).toHaveBeenCalledWith(undefined, undefined, undefined);
  });

  it('lists recovery candidates with an optional limit', async () => {
    const staleDeploymentRecovery = {
      listCandidates: jest.fn().mockResolvedValue([
        { deploymentId: 'dep-stale-1', shouldRecover: true },
      ]),
    } as any;
    const controller = new DeploymentController(
      {
        createRequest: jest.fn(),
        getRequestById: jest.fn(),
        getHealth: jest.fn(),
        getNonceLease: jest.fn(),
        listNonceLeases: jest.fn(),
        listRequests: jest.fn(),
        listSummaries: jest.fn(),
        approveRequest: jest.fn(),
      } as any,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      staleDeploymentRecovery,
    );

    await expect(controller.recoveryCandidates('20')).resolves.toEqual([
      { deploymentId: 'dep-stale-1', shouldRecover: true },
    ]);
    expect(staleDeploymentRecovery.listCandidates).toHaveBeenCalledWith(20);
  });

  it('returns a recovery candidate summary with an optional limit', async () => {
    const staleDeploymentRecovery = {
      listCandidates: jest.fn(),
      summarizeCandidates: jest.fn().mockResolvedValue({
        totalCandidates: 2,
        candidatesNeedingRecovery: 1,
      }),
    } as any;
    const controller = new DeploymentController(
      {
        createRequest: jest.fn(),
        getRequestById: jest.fn(),
        getHealth: jest.fn(),
        getNonceLease: jest.fn(),
        listNonceLeases: jest.fn(),
        listRequests: jest.fn(),
        listSummaries: jest.fn(),
        approveRequest: jest.fn(),
      } as any,
      { listRecent: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      staleDeploymentRecovery,
    );

    await expect(controller.recoveryCandidateSummary('15')).resolves.toEqual({
      totalCandidates: 2,
      candidatesNeedingRecovery: 1,
    });
    expect(staleDeploymentRecovery.summarizeCandidates).toHaveBeenCalledWith(15);
  });

  it('returns the approval queue with a normalized limit', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      getRetryReview: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listApprovalQueue: jest.fn().mockResolvedValue([
        {
          deploymentId: 'dep-approval-1',
          approvalStatus: 'pending',
        },
      ]),
      listSummaries: jest.fn(),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn(), listTimeline: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
    );

    await expect(controller.approvalQueue('12')).resolves.toEqual([
      {
        deploymentId: 'dep-approval-1',
        approvalStatus: 'pending',
      },
    ]);
    expect(deploymentService.listApprovalQueue).toHaveBeenCalledWith(12);
  });

  it('returns validation drift summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      getRetryReview: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listApprovalQueue: jest.fn(),
      listSummaries: jest.fn(),
      getValidationDriftSummary: jest.fn().mockResolvedValue({
        trackedReleases: 2,
        driftedReleases: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn(), listTimeline: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
      { inspectDrainQueue: jest.fn() } as any,
    );

    await expect(
      controller.validationDrift({
        releaseId: 'rel-17' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      trackedReleases: 2,
      driftedReleases: 1,
    });
    expect(deploymentService.getValidationDriftSummary).toHaveBeenCalledWith({
      releaseId: 'rel-17',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns approval override summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      getRetryReview: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listApprovalQueue: jest.fn(),
      listSummaries: jest.fn(),
      getApprovalOverrideSummary: jest.fn().mockResolvedValue({
        approvedDeployments: 4,
        overrideApprovals: 2,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn(), listTimeline: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
      { inspectDrainQueue: jest.fn() } as any,
    );

    await expect(
      controller.approvalOverrides({
        approvedWithOverride: 'true' as any,
        environment: 'production' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      approvedDeployments: 4,
      overrideApprovals: 2,
    });
    expect(deploymentService.getApprovalOverrideSummary).toHaveBeenCalledWith({
      approvedWithOverride: true,
      environment: 'production',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns completion window summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      getRetryReview: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listApprovalQueue: jest.fn(),
      listSummaries: jest.fn(),
      getCompletionWindowSummary: jest.fn().mockResolvedValue({
        completedDeployments: 3,
        slowCompletions: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn(), listTimeline: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
      { inspectDrainQueue: jest.fn() } as any,
    );

    await expect(
      controller.completionWindow({
        environment: 'production' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      completedDeployments: 3,
      slowCompletions: 1,
    });
    expect(deploymentService.getCompletionWindowSummary).toHaveBeenCalledWith({
      environment: 'production',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns release readiness summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      getRetryReview: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listApprovalQueue: jest.fn(),
      listSummaries: jest.fn(),
      getReleaseReadinessSummary: jest.fn().mockResolvedValue({
        trackedReleases: 3,
        blockedReleases: 1,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn(), listTimeline: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
      { inspectDrainQueue: jest.fn() } as any,
    );

    await expect(
      controller.releaseReadiness({
        releaseId: 'rel-77' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      trackedReleases: 3,
      blockedReleases: 1,
    });
    expect(deploymentService.getReleaseReadinessSummary).toHaveBeenCalledWith({
      releaseId: 'rel-77',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns failure escalation summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      getRetryReview: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listApprovalQueue: jest.fn(),
      listSummaries: jest.fn(),
      getFailureEscalationSummary: jest.fn().mockResolvedValue({
        failedDeployments: 3,
        escalationRequired: 2,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn(), listTimeline: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
      { inspectDrainQueue: jest.fn() } as any,
    );

    await expect(
      controller.failureEscalation({
        failureCategory: 'RPC' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      failedDeployments: 3,
      escalationRequired: 2,
    });
    expect(deploymentService.getFailureEscalationSummary).toHaveBeenCalledWith({
      failureCategory: 'rpc',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns worker capacity summary with normalized filters', async () => {
    const deploymentService = {
      createRequest: jest.fn(),
      getRequestById: jest.fn(),
      getHealth: jest.fn(),
      getNonceLease: jest.fn(),
      getRetryReview: jest.fn(),
      listNonceLeases: jest.fn(),
      listRequests: jest.fn(),
      listApprovalQueue: jest.fn(),
      listSummaries: jest.fn(),
      getWorkerCapacitySummary: jest.fn().mockResolvedValue({
        pendingDeployments: 4,
        readyForWorker: 2,
      }),
      approveRequest: jest.fn(),
    } as any;
    const controller = new DeploymentController(
      deploymentService,
      { listRecent: jest.fn(), listTimeline: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
      { inspectDrainQueue: jest.fn() } as any,
    );

    await expect(
      controller.workerCapacity({
        environment: 'staging' as any,
        includeFailures: 'false' as any,
      }),
    ).resolves.toEqual({
      pendingDeployments: 4,
      readyForWorker: 2,
    });
    expect(deploymentService.getWorkerCapacitySummary).toHaveBeenCalledWith({
      environment: 'staging',
      includeFailures: false,
      limit: undefined,
    });
  });

  it('returns worker drain summary when the worker dependency is available', async () => {
    const controller = new DeploymentController(
      {
        createRequest: jest.fn(),
        getRequestById: jest.fn(),
        getHealth: jest.fn(),
        getNonceLease: jest.fn(),
        listNonceLeases: jest.fn(),
        listRequests: jest.fn(),
        listSummaries: jest.fn(),
        approveRequest: jest.fn(),
      } as any,
      { listRecent: jest.fn(), listTimeline: jest.fn() } as any,
      { prepareForBroadcast: jest.fn() } as any,
      buildRecovery() as any,
      {
        inspectDrainQueue: jest.fn().mockResolvedValue({
          requested: 5,
          accepted: ['dep-1', 'dep-2'],
          deferred: ['dep-3'],
          skipped: ['dep-4'],
        }),
      } as any,
    );

    await expect(controller.workerDrain()).resolves.toEqual(
      expect.objectContaining({
        requested: 5,
        accepted: 2,
        deferred: 1,
        skipped: 1,
      }),
    );
  });
});
