import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { DeploymentService } from './deployment.service';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';

describe('DeploymentService', () => {
  let service: DeploymentService;
  let repository: jest.Mocked<Repository<DeploymentRequestEntity>>;
  let configService: jest.Mocked<ConfigService>;
  let gasPolicy: { estimate: jest.Mock };
  let kmsSigner: { signDeployment: jest.Mock };
  let nonceAllocator: { reserve: jest.Mock; releaseByDeploymentId: jest.Mock };
  let deploymentCoordinator: {
    claimBroadcastWindow: jest.Mock;
    releaseBroadcastWindow: jest.Mock;
  };
  let rollbackPlanBuilder: { build: jest.Mock };

  beforeEach(() => {
    repository = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
    } as unknown as jest.Mocked<Repository<DeploymentRequestEntity>>;
    configService = {
      get: jest.fn().mockImplementation((key: string) => {
        if (key === 'runtime.maxAttempts') {
          return 4;
        }

        if (key === 'network.mainnet.reserveNonceLeaseSeconds') {
          return 60;
        }

        if (key === 'network.rinkeby.reserveNonceLeaseSeconds') {
          return 45;
        }

        if (key === 'network.kovan.reserveNonceLeaseSeconds') {
          return 50;
        }

        if (key === 'environmentPolicy.development') {
          return {
            allowMainnet: false,
            requireManualApproval: false,
            rollbackOnFailure: false,
            auditBroadcasts: false,
            allowConcurrentDeployments: true,
            approvalWindowMinutes: 15,
          };
        }

        if (key === 'environmentPolicy.staging') {
          return {
            allowMainnet: false,
            requireManualApproval: true,
            rollbackOnFailure: true,
            auditBroadcasts: true,
            allowConcurrentDeployments: true,
            approvalWindowMinutes: 45,
          };
        }

        if (key === 'environmentPolicy.production') {
          return {
            allowMainnet: true,
            requireManualApproval: true,
            rollbackOnFailure: true,
            auditBroadcasts: true,
            allowConcurrentDeployments: false,
            approvalWindowMinutes: 20,
          };
        }

        return undefined;
      }),
    } as unknown as jest.Mocked<ConfigService>;
    gasPolicy = {
      estimate: jest.fn().mockReturnValue({
        gasLimit: '220000',
        gasPrice: '20',
        source: 'network-default',
      }),
      tuneForRetry: jest.fn().mockReturnValue({
        gasLimit: '242000',
        gasPrice: '24',
        source: 'retry-dampened',
      }),
    };
    kmsSigner = {
      signDeployment: jest.fn().mockResolvedValue({
        txHash: '0xabc',
        signerKeyId: 'alias/deployments-production-mainnet',
        algorithm: 'ECDSA_SHA_256',
        digestInput: '{"deploymentId":"dep-2b"}',
        digestFingerprint: 'abcdef123456',
        signingIntent: 'production:mainnet:TreasuryVault',
      }),
    };
    nonceAllocator = {
      reserve: jest.fn().mockResolvedValue({
        id: 'lease-1',
        nonce: 11,
        expiresAt: new Date('2018-08-29T10:20:00-05:00'),
      }),
      releaseByDeploymentId: jest.fn().mockResolvedValue(undefined),
    };
    deploymentCoordinator = {
      claimBroadcastWindow: jest.fn().mockResolvedValue(true),
      releaseBroadcastWindow: jest.fn().mockResolvedValue(undefined),
    };
    rollbackPlanBuilder = {
      build: jest.fn().mockReturnValue({
        steps: ['cancel-broadcast', 'reconcile-nonce'],
      }),
    };

    service = new DeploymentService(
      repository,
      configService,
      gasPolicy as any,
      kmsSigner as any,
      nonceAllocator as any,
      deploymentCoordinator as any,
      rollbackPlanBuilder as any,
    );
  });

  it('persists requests as pending', async () => {
    const input = {
      releaseId: 'rel-1',
      contractName: 'TreasuryVault',
      requestedBy: 'platform-release',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      constructorArgs: { owner: '0x123' },
      gasOverrides: {
        gasLimit: '240000',
        gasPrice: '14',
      },
    };
    const saved = { ...input, id: 'dep-1', metadata: null, status: DeploymentStatus.Pending };

    repository.create.mockReturnValue(saved as DeploymentRequestEntity);
    repository.save.mockResolvedValue(saved as DeploymentRequestEntity);

    await expect(service.createRequest(input)).resolves.toMatchObject({
      id: 'dep-1',
      status: DeploymentStatus.Pending,
      approvalExpiresAt: expect.any(Date),
      metadata: {
        approvalStatus: 'pending',
        gasOverridesApplied: true,
        gasBudgetSource: 'network-default',
        requestedGasLimit: '240000',
        requestedGasPrice: '14',
      },
    });
  });

  it('rejects mainnet requests from environments that do not allow them', async () => {
    await expect(
      service.createRequest({
        releaseId: 'rel-mainnet',
        contractName: 'TreasuryVault',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Mainnet,
        constructorArgs: {},
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('advances deployments to ready through validation', async () => {
    const deployment = {
      id: 'dep-2',
      status: DeploymentStatus.Pending,
      environment: DeploymentEnvironment.Production,
      attemptCount: 0,
      currentStep: null,
      failureReason: null,
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value);

    await expect(service.markReady('dep-2')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('marks approved requests as ready after validation and signing', async () => {
    const deployment = {
      id: 'dep-2b',
      requestedBy: 'platform-release',
      network: TargetNetwork.Mainnet,
      environment: DeploymentEnvironment.Production,
      status: DeploymentStatus.Pending,
      attemptCount: 0,
      approvedAt: new Date('2018-08-21T09:00:00-05:00'),
      metadata: {
        approvalStatus: 'approved',
      },
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value as DeploymentRequestEntity);

    await expect(service.markReady('dep-2b')).resolves.toMatchObject({
      status: DeploymentStatus.Ready,
      currentStep: 'await-broadcast',
      signerKeyId: 'alias/deployments-production-mainnet',
      metadata: expect.objectContaining({
        nonceLeaseExpiresAt: '2018-08-29T15:20:00.000Z',
        signerAlgorithm: 'ECDSA_SHA_256',
        digestFingerprint: 'abcdef123456',
        signingIntent: 'production:mainnet:TreasuryVault',
      }),
    });
    expect(nonceAllocator.reserve).toHaveBeenCalledWith(
      'dep-2b',
      'platform-release',
      TargetNetwork.Mainnet,
      60,
    );
  });

  it('records the failure reason when a deployment fails', async () => {
    const deployment = {
      id: 'dep-3',
      releaseId: 'rel-3',
      requestedBy: 'platform-release',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      status: DeploymentStatus.Ready,
      attemptCount: 0,
      currentStep: 'await-broadcast',
      failureReason: null,
      metadata: {
        approvalStatus: 'approved',
        nonceLeaseId: 'lease-3',
        reservedNonce: 8,
      },
      approvedBy: 'release-manager',
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value);

    await expect(service.markFailed('dep-3', 'gas estimate rejected')).resolves.toMatchObject({
      status: DeploymentStatus.Failed,
      failureReason: 'gas estimate rejected',
      attemptCount: 1,
      metadata: expect.objectContaining({
        failureCategory: 'unknown',
        retryableFailure: false,
        failureOperatorAction: 'retry',
        rollbackRequiredSteps: expect.any(Number),
        rollbackOptionalSteps: expect.any(Number),
      }),
      rollbackPlan: expect.arrayContaining([
        expect.objectContaining({
          name: 'release-nonce-lease',
        }),
      ]),
    });
  });

  it('requeues failed deployments while attempts remain', async () => {
    const deployment = {
      id: 'dep-4',
      status: DeploymentStatus.Failed,
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      constructorArgs: {
        owner: '0x123',
      },
      gasLimit: '220000',
      gasPrice: '20',
      metadata: null,
      attemptCount: 2,
      currentStep: 'failed',
      failureReason: 'rpc timeout',
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value);

    await expect(service.retryFailedDeployment('dep-4')).resolves.toMatchObject({
      status: DeploymentStatus.Pending,
      currentStep: 'queued',
      failureReason: null,
      gasLimit: '242000',
      gasPrice: '24',
      metadata: expect.objectContaining({
        gasBudgetSource: 'retry-dampened',
        retryAttempt: 2,
      }),
    });
    expect(gasPolicy.tuneForRetry).toHaveBeenCalledWith(
      TargetNetwork.Rinkeby,
      DeploymentEnvironment.Staging,
      2,
      {
        owner: '0x123',
      },
      {
        gasLimit: '220000',
        gasPrice: '20',
      },
    );
  });

  it('does not retry failures that are explicitly marked non-retryable', async () => {
    const deployment = {
      id: 'dep-4b',
      status: DeploymentStatus.Failed,
      environment: DeploymentEnvironment.Production,
      network: TargetNetwork.Mainnet,
      constructorArgs: {},
      gasLimit: '220000',
      gasPrice: '20',
      metadata: {
        retryableFailure: false,
      },
      attemptCount: 1,
      currentStep: 'failed',
      failureReason: 'approval window expired',
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);

    await expect(service.retryFailedDeployment('dep-4b')).resolves.toBe(deployment);
    expect(gasPolicy.tuneForRetry).not.toHaveBeenCalled();
  });

  it('records rollback summary metadata for broadcast failures', async () => {
    const deployment = {
      id: 'dep-rollback-summary',
      releaseId: 'rel-rollback-summary',
      requestedBy: 'platform-release',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      status: DeploymentStatus.Broadcasting,
      attemptCount: 1,
      currentStep: 'submitted-to-network',
      failureReason: null,
      signedTransactionHash: '0xbeef',
      metadata: {
        approvalStatus: 'approved',
        txHash: '0xbeef',
      },
      approvedBy: 'release-manager',
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value);

    await expect(service.markFailed('dep-rollback-summary', 'rpc timeout')).resolves.toMatchObject({
      metadata: expect.objectContaining({
        failureCategory: 'rpc',
        retryableFailure: true,
        rollbackRequiredSteps: 4,
        rollbackOptionalSteps: 2,
        rollbackHasChainFinalityWait: true,
      }),
    });
  });

  it('stores approver details for environments that require approval', async () => {
    const deployment = {
      id: 'dep-6',
      environment: DeploymentEnvironment.Staging,
      approvedAt: null,
      approvedBy: null,
      approvalExpiresAt: new Date('2018-09-04T10:00:00-05:00'),
      approvalOverrideReason: null,
      metadata: {
        approvalStatus: 'pending',
      },
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value as DeploymentRequestEntity);

    await expect(
      service.approveRequest('dep-6', 'release-manager', 'release director requested manual bypass'),
    ).resolves.toMatchObject({
      approvedBy: 'release-manager',
      approvalOverrideReason: 'release director requested manual bypass',
      metadata: {
        approvalStatus: 'approved',
        approvedWithOverride: true,
      },
    });
  });

  it('rejects approvals after the window expires', async () => {
    const deployment = {
      id: 'dep-6b',
      environment: DeploymentEnvironment.Production,
      approvedAt: null,
      approvedBy: null,
      approvalExpiresAt: new Date('2018-09-03T08:30:00-05:00'),
      metadata: {
        approvalStatus: 'pending',
      },
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);

    const realNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-03T08:40:00-05:00').getTime());

    await expect(service.approveRequest('dep-6b', 'release-manager')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          approvalStatus: 'expired',
          approvalExpiredAt: expect.any(String),
        }),
      }),
    );

    Date.now = realNow;
  });

  it('uses shorter approval windows for production requests', async () => {
    const input = {
      releaseId: 'rel-prod-2',
      contractName: 'TreasuryVault',
      requestedBy: 'platform-release',
      environment: DeploymentEnvironment.Production,
      network: TargetNetwork.Mainnet,
      constructorArgs: { owner: '0x123' },
    };
    const saved = {
      ...input,
      id: 'dep-prod-2',
      approvedAt: null,
      approvalExpiresAt: new Date('2018-09-06T09:20:00-05:00'),
      metadata: {
        approvalStatus: 'pending',
      },
      status: DeploymentStatus.Pending,
    };

    repository.create.mockReturnValue(saved as DeploymentRequestEntity);
    repository.save.mockResolvedValue(saved as DeploymentRequestEntity);

    await expect(service.createRequest(input)).resolves.toMatchObject({
      id: 'dep-prod-2',
      status: DeploymentStatus.Pending,
      metadata: expect.objectContaining({
        approvalStatus: 'pending',
      }),
    });
  });

  it('moves ready deployments into broadcasting when a tx hash is recorded', async () => {
    const deployment = {
      id: 'dep-7',
      status: DeploymentStatus.Ready,
      currentStep: 'await-broadcast',
      metadata: {
        approvalStatus: 'approved',
      },
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value as DeploymentRequestEntity);

    await expect(service.recordBroadcastProgress('dep-7', '0xbeef')).resolves.toMatchObject({
      status: DeploymentStatus.Broadcasting,
      currentStep: 'submitted-to-network',
      metadata: expect.objectContaining({
        txHash: '0xbeef',
        phase: 'broadcasted',
      }),
    });
  });

  it('persists expired approval metadata before rejecting markReady', async () => {
    const deployment = {
      id: 'dep-approval-expired-ready',
      requestedBy: 'platform-release',
      network: TargetNetwork.Mainnet,
      environment: DeploymentEnvironment.Production,
      status: DeploymentStatus.Pending,
      attemptCount: 0,
      approvedAt: null,
      approvalExpiresAt: new Date('2018-09-20T08:15:00-05:00'),
      metadata: {
        approvalStatus: 'pending',
      },
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value as DeploymentRequestEntity);

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-20T08:20:00-05:00').getTime());

    await expect(service.markReady('dep-approval-expired-ready')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({
          approvalStatus: 'expired',
          approvalExpiredAt: expect.any(String),
        }),
      }),
    );

    Date.now = realDateNow;
  });

  it('keeps markReady blocked on manual approval while the window is still open', async () => {
    const deployment = {
      id: 'dep-approval-open-ready',
      requestedBy: 'platform-release',
      network: TargetNetwork.Rinkeby,
      environment: DeploymentEnvironment.Staging,
      status: DeploymentStatus.Pending,
      attemptCount: 0,
      approvedAt: null,
      approvalExpiresAt: new Date('2018-09-20T09:00:00-05:00'),
      metadata: {
        approvalStatus: 'pending',
      },
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-20T08:40:00-05:00').getTime());

    await expect(service.markReady('dep-approval-open-ready')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repository.save).not.toHaveBeenCalled();

    Date.now = realDateNow;
  });

  it('moves broadcasting deployments into confirming before success is recorded', async () => {
    const deployment = {
      id: 'dep-8',
      status: DeploymentStatus.Broadcasting,
      currentStep: 'submitted-to-network',
      metadata: {
        txHash: '0xbeef',
      },
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value as DeploymentRequestEntity);

    await expect(service.beginConfirmation('dep-8', 8721)).resolves.toMatchObject({
      status: DeploymentStatus.Confirming,
      currentStep: 'await-confirmation',
      metadata: expect.objectContaining({
        firstObservedBlockNumber: 8721,
        phase: 'confirming',
      }),
    });
  });

  it('lists recent requests without failed deployments by default', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-10',
        status: DeploymentStatus.Succeeded,
        createdAt: new Date('2018-08-31T09:00:00-05:00'),
      },
      {
        id: 'dep-11',
        status: DeploymentStatus.Failed,
        createdAt: new Date('2018-08-30T09:00:00-05:00'),
      },
      {
        id: 'dep-12',
        status: DeploymentStatus.Pending,
        createdAt: new Date('2018-08-29T09:00:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.listRequests()).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-10',
      }),
      expect.objectContaining({
        id: 'dep-12',
      }),
    ]);
    expect(repository.find).toHaveBeenCalledWith({
      where: {},
      order: {
        createdAt: 'DESC',
      },
      take: 50,
    });
  });

  it('passes status and caller filters into request listing', async () => {
    repository.find.mockResolvedValue([] as DeploymentRequestEntity[]);

    await service.listRequests({
      status: DeploymentStatus.Ready,
      requestedBy: 'release-operator',
      includeFailures: true,
      limit: 200,
    });

    expect(repository.find).toHaveBeenCalledWith({
      where: {
        status: DeploymentStatus.Ready,
        requestedBy: 'release-operator',
      },
      order: {
        createdAt: 'DESC',
      },
      take: 100,
    });
  });

  it('filters request listings by approval status after loading recent rows', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-filter-1',
        status: DeploymentStatus.Pending,
        metadata: {
          approvalStatus: 'pending',
        },
        createdAt: new Date('2018-10-05T09:00:00-05:00'),
      },
      {
        id: 'dep-filter-2',
        status: DeploymentStatus.Ready,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-10-05T08:55:00-05:00'),
      },
      {
        id: 'dep-filter-3',
        status: DeploymentStatus.Pending,
        metadata: null,
        createdAt: new Date('2018-10-05T08:45:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        approvalStatus: 'approved',
        includeFailures: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-filter-2',
      }),
    ]);
  });

  it('applies approval filtering after failed deployments are removed by default', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-filter-4',
        status: DeploymentStatus.Failed,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-10-05T09:20:00-05:00'),
      },
      {
        id: 'dep-filter-5',
        status: DeploymentStatus.Ready,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-10-05T09:10:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        approvalStatus: 'approved',
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-filter-5',
      }),
    ]);
  });

  it('treats missing approval metadata as unknown during filtering', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-filter-6',
        status: DeploymentStatus.Pending,
        metadata: null,
        createdAt: new Date('2018-10-05T09:30:00-05:00'),
      },
      {
        id: 'dep-filter-7',
        status: DeploymentStatus.Pending,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-10-05T09:25:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        approvalStatus: 'unknown',
        includeFailures: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-filter-6',
      }),
    ]);
  });

  it('filters request listings by failure category after approval filtering', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-failure-filter-1',
        status: DeploymentStatus.Failed,
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-05T14:05:00-05:00'),
      },
      {
        id: 'dep-failure-filter-2',
        status: DeploymentStatus.Failed,
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'nonce',
        },
        createdAt: new Date('2018-10-05T14:00:00-05:00'),
      },
      {
        id: 'dep-failure-filter-3',
        status: DeploymentStatus.Failed,
        metadata: {
          approvalStatus: 'pending',
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-05T13:55:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        approvalStatus: 'approved',
        failureCategory: 'rpc',
        includeFailures: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-failure-filter-1',
      }),
    ]);
  });

  it('filters request listings by signer alias after metadata filters', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-signer-filter-1',
        status: DeploymentStatus.Ready,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-19T09:00:00-05:00'),
      },
      {
        id: 'dep-signer-filter-2',
        status: DeploymentStatus.Ready,
        signerKeyId: 'alias/deployments-staging-rinkeby',
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-19T08:55:00-05:00'),
      },
      {
        id: 'dep-signer-filter-3',
        status: DeploymentStatus.Ready,
        signerKeyId: null,
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-19T08:50:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        approvalStatus: 'approved',
        failureCategory: 'rpc',
        signerKeyId: 'alias/deployments-production-mainnet',
        includeFailures: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-signer-filter-1',
      }),
    ]);
  });

  it('filters request listings by operator action before signer filtering', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-action-filter-1',
        status: DeploymentStatus.Failed,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'rpc',
          failureOperatorAction: 'inspect-rpc',
        },
        createdAt: new Date('2018-10-19T15:00:00-05:00'),
      },
      {
        id: 'dep-action-filter-2',
        status: DeploymentStatus.Failed,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'rpc',
          failureOperatorAction: 'review-approval',
        },
        createdAt: new Date('2018-10-19T14:55:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        failureCategory: 'rpc',
        failureOperatorAction: 'inspect-rpc',
        signerKeyId: 'alias/deployments-production-mainnet',
        includeFailures: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-action-filter-1',
      }),
    ]);
  });

  it('filters request listings to approvals that were granted with an override', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-override-filter-1',
        status: DeploymentStatus.Ready,
        metadata: {
          approvalStatus: 'approved',
          approvedWithOverride: true,
        },
        createdAt: new Date('2018-10-22T09:00:00-05:00'),
      },
      {
        id: 'dep-override-filter-2',
        status: DeploymentStatus.Ready,
        metadata: {
          approvalStatus: 'approved',
          approvedWithOverride: false,
        },
        createdAt: new Date('2018-10-22T08:55:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        approvalStatus: 'approved',
        approvedWithOverride: true,
        includeFailures: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-override-filter-1',
      }),
    ]);
  });

  it('leaves non-override approvals visible when the override flag is omitted', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-override-filter-3',
        status: DeploymentStatus.Ready,
        metadata: {
          approvalStatus: 'approved',
          approvedWithOverride: false,
        },
        createdAt: new Date('2018-10-22T09:10:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        approvalStatus: 'approved',
        includeFailures: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-override-filter-3',
      }),
    ]);
  });

  it('returns an empty list when only non-override approvals match the rest of the filter set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-override-filter-4',
        status: DeploymentStatus.Failed,
        metadata: {
          approvalStatus: 'approved',
          approvedWithOverride: false,
          failureCategory: 'approval',
        },
        createdAt: new Date('2018-10-22T09:20:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        approvalStatus: 'approved',
        approvedWithOverride: true,
        failureCategory: 'approval',
        includeFailures: true,
      }),
    ).resolves.toEqual([]);
  });

  it('keeps rows with missing override metadata out of override-specific filters', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-override-filter-5',
        status: DeploymentStatus.Ready,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-10-22T09:25:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        approvedWithOverride: true,
        includeFailures: true,
      }),
    ).resolves.toEqual([]);
  });

  it('applies every in-memory metadata filter together through the shared list predicate', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-shared-filter-1',
        status: DeploymentStatus.Failed,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          approvalStatus: 'approved',
          approvedWithOverride: true,
          failureCategory: 'rpc',
          failureOperatorAction: 'inspect-rpc',
        },
        createdAt: new Date('2018-10-22T15:10:00-05:00'),
      },
      {
        id: 'dep-shared-filter-2',
        status: DeploymentStatus.Failed,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          approvalStatus: 'approved',
          approvedWithOverride: false,
          failureCategory: 'rpc',
          failureOperatorAction: 'inspect-rpc',
        },
        createdAt: new Date('2018-10-22T15:05:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        includeFailures: true,
        approvalStatus: 'approved',
        approvedWithOverride: true,
        failureCategory: 'rpc',
        failureOperatorAction: 'inspect-rpc',
        signerKeyId: 'alias/deployments-production-mainnet',
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-shared-filter-1',
      }),
    ]);
  });

  it('returns an empty list when the operator action does not match', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-action-filter-3',
        status: DeploymentStatus.Failed,
        metadata: {
          failureCategory: 'approval',
          failureOperatorAction: 'review-approval',
        },
        createdAt: new Date('2018-10-19T15:15:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        failureOperatorAction: 'inspect-rpc',
        includeFailures: true,
      }),
    ).resolves.toEqual([]);
  });

  it('ignores deployments with missing operator action metadata in action-specific filters', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-action-filter-4',
        status: DeploymentStatus.Failed,
        metadata: {
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-19T15:20:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        failureOperatorAction: 'inspect-rpc',
        includeFailures: true,
      }),
    ).resolves.toEqual([]);
  });

  it('returns an empty signer-filtered list when no deployment used the alias', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-signer-filter-4',
        status: DeploymentStatus.Ready,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-10-19T09:15:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        signerKeyId: 'alias/deployments-staging-rinkeby',
        includeFailures: true,
      }),
    ).resolves.toEqual([]);
  });

  it('keeps deployments with missing signer aliases out of signer-specific views', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-signer-filter-5',
        status: DeploymentStatus.Ready,
        signerKeyId: null,
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-19T09:25:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        signerKeyId: 'alias/deployments-production-mainnet',
        includeFailures: true,
      }),
    ).resolves.toEqual([]);
  });

  it('keeps healthy rows out of failure-category filters when failures are excluded', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-failure-filter-4',
        status: DeploymentStatus.Ready,
        metadata: {
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-05T14:25:00-05:00'),
      },
      {
        id: 'dep-failure-filter-5',
        status: DeploymentStatus.Failed,
        metadata: {
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-05T14:15:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        failureCategory: 'rpc',
      }),
    ).resolves.toEqual([]);
  });

  it('ignores rows without a matching failure category when metadata is absent', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-failure-filter-6',
        status: DeploymentStatus.Failed,
        metadata: null,
        createdAt: new Date('2018-10-05T15:45:00-05:00'),
      },
      {
        id: 'dep-failure-filter-7',
        status: DeploymentStatus.Failed,
        metadata: {
          failureCategory: 'approval',
        },
        createdAt: new Date('2018-10-05T15:35:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listRequests({
        failureCategory: 'approval',
        includeFailures: true,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-failure-filter-7',
      }),
    ]);
  });

  it('maps request listings into deployment summaries for dashboards', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-13',
        releaseId: 'rel-13',
        contractName: 'TreasuryVault',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Ready,
        currentStep: 'await-broadcast',
        attemptCount: 1,
        requestedBy: 'release-operator',
        approvedBy: 'release-manager',
        metadata: {
        approvalStatus: 'approved',
        gasBudgetSource: 'manual-override',
        requestedGasPrice: '18',
        digestFingerprint: 'abc123def456',
        failureCategory: 'rpc',
        failureOperatorAction: 'inspect-rpc',
      },
      createdAt: new Date('2018-09-07T09:00:00-05:00'),
      updatedAt: new Date('2018-09-07T09:05:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.listSummaries({
        status: DeploymentStatus.Ready,
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-13',
        releaseId: 'rel-13',
        approvalStatus: 'approved',
        gasBudgetSource: 'manual-override',
        requestedGasPrice: '18',
        digestFingerprint: 'abc123def456',
        failureCategory: 'rpc',
        failureOperatorAction: 'inspect-rpc',
      }),
    ]);
  });

  it('builds a status rollup from recent deployments including failures', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-rollup-1',
        status: DeploymentStatus.Pending,
        metadata: {
          approvalStatus: 'pending',
        },
        createdAt: new Date('2018-10-08T09:00:00-05:00'),
      },
      {
        id: 'dep-rollup-2',
        status: DeploymentStatus.Failed,
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'rpc',
          retryableFailure: true,
        },
        createdAt: new Date('2018-10-08T08:50:00-05:00'),
      },
      {
        id: 'dep-rollup-3',
        status: DeploymentStatus.Ready,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-10-08T08:40:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.getStatusRollup({
        environment: DeploymentEnvironment.Staging,
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        total: 3,
        active: 2,
        failed: 1,
        awaitingApproval: 1,
        withRetryableFailures: 1,
      }),
    );
    expect(repository.find).toHaveBeenCalledWith({
      where: {
        environment: DeploymentEnvironment.Staging,
      },
      order: {
        createdAt: 'DESC',
      },
      take: 50,
    });
  });

  it('builds a failure rollup from failed deployments in the filtered set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-failure-rollup-1',
        status: DeploymentStatus.Failed,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'rpc',
          failureOperatorAction: 'inspect-rpc',
          retryableFailure: true,
        },
        createdAt: new Date('2018-10-09T15:00:00-05:00'),
      },
      {
        id: 'dep-failure-rollup-2',
        status: DeploymentStatus.Failed,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'approval',
          failureOperatorAction: 'review-approval',
          retryableFailure: false,
        },
        createdAt: new Date('2018-10-09T14:50:00-05:00'),
      },
      {
        id: 'dep-failure-rollup-3',
        status: DeploymentStatus.Ready,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-10-09T14:40:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.getFailureRollup({
        environment: DeploymentEnvironment.Production,
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        totalFailures: 2,
        retryableFailures: 1,
        byCategory: expect.arrayContaining([
          expect.objectContaining({
            category: 'rpc',
          }),
          expect.objectContaining({
            category: 'approval',
          }),
        ]),
      }),
    );
  });

  it('builds an approval overview from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-approval-overview-1',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          approvalStatus: 'pending',
        },
        createdAt: new Date('2018-10-12T09:00:00-05:00'),
      },
      {
        id: 'dep-approval-overview-2',
        status: DeploymentStatus.Ready,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          approvalStatus: 'approved',
          approvedWithOverride: true,
        },
        createdAt: new Date('2018-10-12T08:45:00-05:00'),
      },
      {
        id: 'dep-approval-overview-3',
        status: DeploymentStatus.Failed,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          approvalStatus: 'expired',
        },
        createdAt: new Date('2018-10-12T08:30:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.getApprovalOverview({
        environment: DeploymentEnvironment.Production,
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        totalManualApprovals: 3,
        pendingApprovals: 1,
        expiredApprovals: 1,
        approvedWithOverride: 1,
      }),
    );
  });

  it('builds nonce pressure from reserved deployments in the filtered set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-nonce-pressure-1',
        status: DeploymentStatus.Ready,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          nonceLeaseId: 'lease-1',
        },
        createdAt: new Date('2018-10-15T09:00:00-05:00'),
      },
      {
        id: 'dep-nonce-pressure-2',
        status: DeploymentStatus.Broadcasting,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          nonceLeaseId: 'lease-2',
        },
        createdAt: new Date('2018-10-15T08:45:00-05:00'),
      },
      {
        id: 'dep-nonce-pressure-3',
        status: DeploymentStatus.Confirming,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Rinkeby,
        metadata: {
          nonceLeaseId: 'lease-3',
        },
        createdAt: new Date('2018-10-15T08:30:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.getNoncePressure({
        environment: DeploymentEnvironment.Production,
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        activeReservations: 3,
        blockedReadyDeployments: 1,
        broadcastingDeployments: 1,
        confirmingDeployments: 1,
      }),
    );
  });

  it('builds signer summary from signed deployments in the filtered set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-signer-summary-1',
        status: DeploymentStatus.Ready,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          digestFingerprint: 'abc123',
        },
        createdAt: new Date('2018-10-16T15:00:00-05:00'),
      },
      {
        id: 'dep-signer-summary-2',
        status: DeploymentStatus.Ready,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {},
        createdAt: new Date('2018-10-16T14:45:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(
      service.getSignerSummary({
        environment: DeploymentEnvironment.Production,
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        totalSignedDeployments: 2,
        deploymentsWithFingerprint: 1,
      }),
    );
  });

  it('keeps signer summary empty when the filtered set has no signer aliases', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-signer-summary-3',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        signerKeyId: null,
        metadata: null,
        createdAt: new Date('2018-10-16T15:30:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getSignerSummary()).resolves.toEqual({
      totalSignedDeployments: 0,
      deploymentsWithFingerprint: 0,
      bySigner: [],
    });
  });

  it('builds release activity summary from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-release-summary-1',
        releaseId: 'rel-a',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        metadata: {
          approvalStatus: 'pending',
        },
        createdAt: new Date('2018-10-18T15:00:00-05:00'),
      },
      {
        id: 'dep-release-summary-2',
        releaseId: 'rel-a',
        status: DeploymentStatus.Ready,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-10-18T14:50:00-05:00'),
      },
      {
        id: 'dep-release-summary-3',
        releaseId: 'rel-b',
        status: DeploymentStatus.Failed,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        metadata: {
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-18T14:40:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getReleaseActivitySummary()).resolves.toEqual(
      expect.objectContaining({
        totalReleases: 2,
        releasesWithFailures: 1,
        releasesAwaitingApproval: 1,
      }),
    );
  });

  it('returns an empty release activity summary when no deployments match', async () => {
    repository.find.mockResolvedValue([] as DeploymentRequestEntity[]);

    await expect(service.getReleaseActivitySummary()).resolves.toEqual({
      totalReleases: 0,
      releasesWithFailures: 0,
      releasesAwaitingApproval: 0,
      releases: [],
    });
  });

  it('builds digest coverage from signed deployments in the filtered set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-digest-coverage-1',
        status: DeploymentStatus.Ready,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          digestFingerprint: 'abc123',
        },
        createdAt: new Date('2018-10-23T15:00:00-05:00'),
      },
      {
        id: 'dep-digest-coverage-2',
        status: DeploymentStatus.Ready,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {},
        createdAt: new Date('2018-10-23T14:55:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getDigestCoverage()).resolves.toEqual(
      expect.objectContaining({
        totalSignedDeployments: 2,
        withDigestFingerprint: 1,
        withoutDigestFingerprint: 1,
      }),
    );
  });

  it('builds environment activity summary from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-environment-summary-1',
        releaseId: 'rel-env-1',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          approvalStatus: 'pending',
        },
        createdAt: new Date('2018-10-25T09:00:00-05:00'),
      },
      {
        id: 'dep-environment-summary-2',
        releaseId: 'rel-env-2',
        status: DeploymentStatus.Failed,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        metadata: {
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-25T08:55:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getEnvironmentActivitySummary()).resolves.toEqual({
      environments: [
        expect.objectContaining({
          environment: DeploymentEnvironment.Production,
          awaitingApproval: 1,
        }),
        expect.objectContaining({
          environment: DeploymentEnvironment.Staging,
          failedDeployments: 1,
        }),
      ],
    });
  });

  it('builds network activity summary from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-network-summary-1',
        releaseId: 'rel-net-1',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          approvalStatus: 'pending',
        },
        createdAt: new Date('2018-10-26T15:00:00-05:00'),
      },
      {
        id: 'dep-network-summary-2',
        releaseId: 'rel-net-2',
        status: DeploymentStatus.Failed,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        metadata: {
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-26T14:55:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getNetworkActivitySummary()).resolves.toEqual({
      networks: [
        expect.objectContaining({
          network: TargetNetwork.Mainnet,
          awaitingApproval: 1,
        }),
        expect.objectContaining({
          network: TargetNetwork.Rinkeby,
          failedDeployments: 1,
        }),
      ],
    });
  });

  it('builds requester activity summary from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-requester-summary-1',
        requestedBy: 'platform-release',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          approvalStatus: 'pending',
        },
        createdAt: new Date('2018-10-29T15:00:00-05:00'),
      },
      {
        id: 'dep-requester-summary-2',
        requestedBy: 'growth-tools',
        status: DeploymentStatus.Failed,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        metadata: {
          failureCategory: 'rpc',
        },
        createdAt: new Date('2018-10-29T14:55:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getRequesterActivitySummary()).resolves.toEqual({
      requesters: [
        expect.objectContaining({
          requestedBy: 'growth-tools',
          failedDeployments: 1,
        }),
        expect.objectContaining({
          requestedBy: 'platform-release',
          awaitingApproval: 1,
        }),
      ],
    });
  });

  it('builds approval wait summary from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-approval-wait-1',
        releaseId: 'rel-approval-wait-1',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Pending,
        metadata: {
          approvalStatus: 'pending',
        },
        approvalRequestedAt: new Date('2018-10-30T09:40:00-05:00'),
        approvalExpiresAt: new Date('2018-10-30T10:10:00-05:00'),
        createdAt: new Date('2018-10-30T09:40:00-05:00'),
      },
      {
        id: 'dep-approval-wait-2',
        releaseId: 'rel-approval-wait-2',
        requestedBy: 'growth-tools',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Pending,
        metadata: {
          approvalStatus: 'approved',
        },
        approvalRequestedAt: new Date('2018-10-30T09:15:00-05:00'),
        approvalExpiresAt: new Date('2018-10-30T10:00:00-05:00'),
        approvedAt: new Date('2018-10-30T09:30:00-05:00'),
        createdAt: new Date('2018-10-30T09:15:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-10-30T10:00:00-05:00').getTime());

    await expect(service.getApprovalWaitSummary()).resolves.toEqual({
      totalRequests: 2,
      pendingRequests: 1,
      approvedRequests: 1,
      expiredRequests: 0,
      overdueRequests: 0,
      requestsWithOverride: 0,
      averageWaitMinutes: 18,
      longestPendingWaitMinutes: 20,
      byEnvironment: [
        expect.objectContaining({
          environment: DeploymentEnvironment.Production,
          pendingRequests: 1,
        }),
        expect.objectContaining({
          environment: DeploymentEnvironment.Staging,
          averageWaitMinutes: 15,
        }),
      ],
      buckets: [
        expect.objectContaining({
          bucket: 'approved-fast',
          requestCount: 1,
        }),
        expect.objectContaining({
          bucket: 'pending-aging',
          requestCount: 1,
        }),
      ],
    });

    Date.now = realDateNow;
  });

  it('builds retry pressure summary from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-retry-pressure-1',
        releaseId: 'rel-retry-pressure-1',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Failed,
        attemptCount: 2,
        metadata: {
          failureCategory: 'rpc',
          retryableFailure: true,
        },
        createdAt: new Date('2018-11-01T09:00:00-05:00'),
      },
      {
        id: 'dep-retry-pressure-2',
        releaseId: 'rel-retry-pressure-2',
        requestedBy: 'growth-tools',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Failed,
        attemptCount: 4,
        metadata: {
          failureCategory: 'approval',
          retryableFailure: false,
        },
        createdAt: new Date('2018-11-01T08:50:00-05:00'),
      },
      {
        id: 'dep-retry-pressure-3',
        releaseId: 'rel-retry-pressure-3',
        requestedBy: 'growth-tools',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Ready,
        attemptCount: 2,
        metadata: {
          retryAttempt: 2,
        },
        createdAt: new Date('2018-11-01T08:45:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getRetryPressureSummary()).resolves.toEqual({
      totalFailedDeployments: 2,
      retryableFailures: 1,
      exhaustedFailures: 1,
      activeRetries: 1,
      averageAttempts: 3,
      byFailureCategory: [
        expect.objectContaining({
          failureCategory: 'approval',
          exhaustedFailures: 1,
        }),
        expect.objectContaining({
          failureCategory: 'rpc',
          retryableFailures: 1,
        }),
      ],
      attemptBuckets: [
        expect.objectContaining({
          bucket: 'aging',
          deploymentCount: 1,
        }),
        expect.objectContaining({
          bucket: 'exhausted',
          deploymentCount: 1,
        }),
      ],
    });
  });

  it('builds rollback readiness summary from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-rollback-readiness-1',
        releaseId: 'rel-rollback-readiness-1',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Failed,
        rollbackPlan: [
          {
            name: 'wait-for-chain-finality',
            required: true,
            details: {},
          },
          {
            name: 'release-nonce-lease',
            required: true,
            details: {},
          },
        ],
        createdAt: new Date('2018-11-02T10:00:00-05:00'),
      },
      {
        id: 'dep-rollback-readiness-2',
        releaseId: 'rel-rollback-readiness-2',
        requestedBy: 'growth-tools',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Ready,
        rollbackPlan: [
          {
            name: 'release-nonce-lease',
            required: true,
            details: {},
          },
          {
            name: 'emit-rollback-audit',
            required: true,
            details: {},
          },
          {
            name: 'reconcile-signer-session',
            required: false,
            details: {},
          },
        ],
        createdAt: new Date('2018-11-02T09:45:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getRollbackReadinessSummary()).resolves.toEqual({
      deploymentsWithRollbackPlan: 2,
      activeRollbackRisk: 1,
      plansRequiringChainFinalityWait: 1,
      plansMissingSignerCleanup: 1,
      averageRequiredSteps: 2,
      byEnvironment: [
        expect.objectContaining({
          environment: DeploymentEnvironment.Production,
          activeRollbackRisk: 1,
        }),
        expect.objectContaining({
          environment: DeploymentEnvironment.Staging,
          averageRequiredSteps: 2,
        }),
      ],
      readinessBands: [
        expect.objectContaining({
          band: 'light',
          deploymentCount: 1,
        }),
        expect.objectContaining({
          band: 'watch',
          deploymentCount: 1,
        }),
      ],
    });
  });

  it('builds broadcast latency summary from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-broadcast-latency-1',
        releaseId: 'rel-broadcast-latency-1',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Broadcasting,
        lastTransitionAt: new Date('2018-11-05T10:00:00.000Z'),
        metadata: {
          broadcastedAt: '2018-11-05T10:12:00.000Z',
        },
        createdAt: new Date('2018-11-05T10:00:00.000Z'),
      },
      {
        id: 'dep-broadcast-latency-2',
        releaseId: 'rel-broadcast-latency-2',
        requestedBy: 'growth-tools',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Ready,
        lastTransitionAt: new Date('2018-11-05T10:05:00.000Z'),
        metadata: {},
        createdAt: new Date('2018-11-05T10:05:00.000Z'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getBroadcastLatencySummary()).resolves.toEqual({
      totalBroadcastedDeployments: 1,
      averageQueueMinutes: 12,
      fastBroadcasts: 0,
      slowBroadcasts: 0,
      currentlyQueued: 1,
      phaseMismatches: 0,
      byEnvironment: [
        expect.objectContaining({
          environment: DeploymentEnvironment.Production,
          fastBroadcasts: 0,
          averageQueueMinutes: 12,
        }),
      ],
      buckets: [
        expect.objectContaining({
          bucket: 'queued',
          deploymentCount: 1,
        }),
        expect.objectContaining({
          bucket: 'steady',
          deploymentCount: 1,
        }),
      ],
    });
  });

  it('builds confirmation latency summary from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-confirmation-latency-1',
        releaseId: 'rel-confirmation-latency-1',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Succeeded,
        metadata: {
          confirmationStartedAt: '2018-11-06T10:00:00.000Z',
          confirmedAt: '2018-11-06T10:06:00.000Z',
          phase: 'confirmed',
        },
        createdAt: new Date('2018-11-06T10:00:00.000Z'),
      },
      {
        id: 'dep-confirmation-latency-2',
        releaseId: 'rel-confirmation-latency-2',
        requestedBy: 'growth-tools',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Confirming,
        metadata: {
          confirmationStartedAt: '2018-11-06T10:12:00.000Z',
          phase: 'confirming',
        },
        createdAt: new Date('2018-11-06T10:12:00.000Z'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getConfirmationLatencySummary()).resolves.toEqual({
      totalConfirmedDeployments: 1,
      inFlightConfirmations: 1,
      averageConfirmationMinutes: 6,
      delayedConfirmations: 0,
      staleInFlightConfirmations: 0,
      byNetwork: [
        expect.objectContaining({
          network: TargetNetwork.Mainnet,
          averageConfirmationMinutes: 6,
        }),
      ],
      buckets: [
        expect.objectContaining({
          bucket: 'fast',
          deploymentCount: 1,
        }),
        expect.objectContaining({
          bucket: 'in-flight',
          deploymentCount: 1,
        }),
      ],
    });
  });

  it('builds completion signal summary from the filtered deployment set', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-completion-signal-1',
        releaseId: 'rel-completion-signal-1',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Succeeded,
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          confirmedAt: '2018-11-07T10:20:00.000Z',
          confirmedBlockNumber: 1200,
          phase: 'confirmed',
        },
        createdAt: new Date('2018-11-07T10:20:00.000Z'),
      },
      {
        id: 'dep-completion-signal-2',
        releaseId: 'rel-completion-signal-2',
        requestedBy: 'growth-tools',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Failed,
        signerKeyId: null,
        metadata: {},
        updatedAt: new Date('2018-11-07T10:10:00.000Z'),
        createdAt: new Date('2018-11-07T10:10:00.000Z'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getCompletionSignalSummary()).resolves.toEqual({
      totalCompletions: 2,
      confirmedCompletions: 1,
      failedCompletions: 1,
      completionsWithoutTimestamp: 0,
      bySigner: [
        expect.objectContaining({
          signerKeyId: 'alias/deployments-production-mainnet',
          confirmedCompletions: 1,
        }),
        expect.objectContaining({
          signerKeyId: 'unknown',
          failedCompletions: 1,
        }),
      ],
      byRelease: [
        expect.objectContaining({
          releaseId: 'rel-completion-signal-1',
          finalPhases: ['confirmed'],
        }),
        expect.objectContaining({
          releaseId: 'rel-completion-signal-2',
          finalPhases: ['failed'],
        }),
      ],
    });
  });

  it('returns empty digest coverage when the filtered set has no signed rows', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-digest-coverage-3',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        signerKeyId: null,
        metadata: null,
        createdAt: new Date('2018-10-23T15:25:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getDigestCoverage()).resolves.toEqual({
      totalSignedDeployments: 0,
      withDigestFingerprint: 0,
      withoutDigestFingerprint: 0,
      byEnvironment: [],
      bySigner: [],
    });
  });

  it('summarizes validation drift by release', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-validation-1',
        releaseId: 'rel-validation-1',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        metadata: {
          validationResult: 'passed',
          validationMode: 'strict',
        },
        createdAt: new Date('2018-11-08T08:00:00.000Z'),
      },
      {
        id: 'dep-validation-2',
        releaseId: 'rel-validation-1',
        status: DeploymentStatus.Ready,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        metadata: {
          validationResult: 'warning',
          validationMode: 'strict',
        },
        createdAt: new Date('2018-11-08T08:05:00.000Z'),
      },
      {
        id: 'dep-validation-3',
        releaseId: 'rel-validation-2',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        metadata: {
          validationMode: 'strict',
        },
        createdAt: new Date('2018-11-08T08:10:00.000Z'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getValidationDriftSummary()).resolves.toEqual({
      trackedReleases: 2,
      driftedReleases: 1,
      driftedDeployments: 2,
      missingValidationResults: 1,
      productionDriftedDeployments: 0,
      byRelease: [
        expect.objectContaining({
          releaseId: 'rel-validation-1',
          environments: ['staging'],
          attentionLevel: 'critical',
        }),
        expect.objectContaining({
          releaseId: 'rel-validation-2',
          environments: ['production'],
          attentionLevel: 'watch',
        }),
      ],
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 1,
          driftedDeployments: 0,
          missingValidationResults: 1,
        },
        {
          environment: 'staging',
          deploymentCount: 2,
          driftedDeployments: 2,
          missingValidationResults: 0,
        },
      ],
      buckets: [
        {
          bucket: 'critical',
          deploymentCount: 2,
          releases: ['rel-validation-1'],
        },
        {
          bucket: 'watch',
          deploymentCount: 1,
          releases: ['rel-validation-2'],
        },
      ],
    });
  });

  it('summarizes approval overrides by approver', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-override-1',
        approvedBy: 'alex',
        approvalOverrideReason: 'expedited release train',
        environment: DeploymentEnvironment.Production,
        metadata: {
          approvalStatus: 'approved',
          approvedWithOverride: true,
        },
        createdAt: new Date('2018-11-09T08:00:00.000Z'),
      },
      {
        id: 'dep-override-2',
        approvedBy: 'alex',
        approvalOverrideReason: null,
        environment: DeploymentEnvironment.Staging,
        metadata: {
          approvalStatus: 'approved',
          approvedWithOverride: false,
        },
        createdAt: new Date('2018-11-09T08:05:00.000Z'),
      },
      {
        id: 'dep-override-3',
        approvedBy: 'sam',
        approvalOverrideReason: null,
        environment: DeploymentEnvironment.Production,
        metadata: {
          approvalStatus: 'approved',
          approvedWithOverride: true,
        },
        createdAt: new Date('2018-11-09T08:10:00.000Z'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getApprovalOverrideSummary()).resolves.toEqual({
      approvedDeployments: 3,
      overrideApprovals: 2,
      missingOverrideReasons: 1,
      productionOverrides: 2,
      attentionEnvironments: 1,
      byApprover: [
        expect.objectContaining({
          approvedBy: 'alex',
          attentionLevel: 'watch',
        }),
        expect.objectContaining({
          approvedBy: 'sam',
          attentionLevel: 'critical',
        }),
      ],
      byEnvironment: [
        {
          environment: 'production',
          approvedDeployments: 2,
          overrideApprovals: 2,
          missingOverrideReasons: 1,
          attentionLevel: 'critical',
        },
        {
          environment: 'staging',
          approvedDeployments: 1,
          overrideApprovals: 0,
          missingOverrideReasons: 0,
          attentionLevel: 'steady',
        },
      ],
      buckets: [
        {
          bucket: 'critical',
          deploymentCount: 1,
          approvers: ['sam'],
        },
        {
          bucket: 'watch',
          deploymentCount: 2,
          approvers: ['alex'],
        },
      ],
    });
  });

  it('summarizes completion windows by environment', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-completion-window-1',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Succeeded,
        metadata: {
          confirmedAt: '2018-11-10T09:18:00.000Z',
        },
        createdAt: new Date('2018-11-10T09:00:00.000Z'),
      },
      {
        id: 'dep-completion-window-2',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Failed,
        metadata: {},
        updatedAt: new Date('2018-11-10T10:40:00.000Z'),
        createdAt: new Date('2018-11-10T10:00:00.000Z'),
      },
      {
        id: 'dep-completion-window-3',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Failed,
        metadata: {},
        createdAt: new Date('2018-11-10T11:00:00.000Z'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getCompletionWindowSummary()).resolves.toEqual({
      completedDeployments: 3,
      averageCompletionMinutes: 29,
      slowCompletions: 1,
      unknownCompletionTimes: 1,
      productionSlowCompletions: 1,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          averageCompletionMinutes: 29,
          slowCompletions: 1,
          unknownCompletionTimes: 0,
        },
        {
          environment: 'staging',
          deploymentCount: 1,
          averageCompletionMinutes: 0,
          slowCompletions: 0,
          unknownCompletionTimes: 1,
        },
      ],
      byNetwork: [
        {
          network: 'mainnet',
          deploymentCount: 2,
          slowCompletions: 1,
          unknownCompletionTimes: 0,
        },
        {
          network: 'rinkeby',
          deploymentCount: 1,
          slowCompletions: 0,
          unknownCompletionTimes: 1,
        },
      ],
      buckets: [
        {
          bucket: 'slow',
          deploymentCount: 2,
          environments: ['production'],
        },
        {
          bucket: 'unknown',
          deploymentCount: 1,
          environments: ['staging'],
        },
      ],
    });
  });

  it('summarizes release readiness by release id', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-release-ready-1',
        releaseId: 'rel-ready',
        status: DeploymentStatus.Ready,
        environment: DeploymentEnvironment.Production,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-11-11T09:00:00.000Z'),
      },
      {
        id: 'dep-release-ready-2',
        releaseId: 'rel-waiting',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Staging,
        metadata: {
          approvalStatus: 'pending',
        },
        createdAt: new Date('2018-11-11T09:05:00.000Z'),
      },
      {
        id: 'dep-release-ready-3',
        releaseId: 'rel-blocked',
        status: DeploymentStatus.Failed,
        environment: DeploymentEnvironment.Production,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-11-11T09:10:00.000Z'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getReleaseReadinessSummary()).resolves.toEqual({
      trackedReleases: 3,
      readyReleases: 1,
      blockedReleases: 1,
      releasesAwaitingApproval: 1,
      productionBlockedReleases: 1,
      byRelease: [
        expect.objectContaining({
          releaseId: 'rel-blocked',
          attentionLevel: 'blocked',
        }),
        expect.objectContaining({
          releaseId: 'rel-ready',
          attentionLevel: 'ready',
        }),
        expect.objectContaining({
          releaseId: 'rel-waiting',
          attentionLevel: 'waiting-approval',
        }),
      ],
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          blockedReleases: 1,
          releasesAwaitingApproval: 0,
        },
        {
          environment: 'staging',
          deploymentCount: 1,
          blockedReleases: 0,
          releasesAwaitingApproval: 1,
        },
      ],
      buckets: [
        {
          bucket: 'blocked',
          deploymentCount: 1,
          releases: ['rel-blocked'],
        },
        {
          bucket: 'ready',
          deploymentCount: 1,
          releases: ['rel-ready'],
        },
        {
          bucket: 'waiting-approval',
          deploymentCount: 1,
          releases: ['rel-waiting'],
        },
      ],
    });
  });

  it('summarizes failure escalation by operator action', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-escalation-1',
        status: DeploymentStatus.Failed,
        metadata: {
          failureCategory: 'rpc',
          failureOperatorAction: 'inspect-rpc',
          retryableFailure: true,
        },
        createdAt: new Date('2018-11-12T09:00:00.000Z'),
      },
      {
        id: 'dep-escalation-2',
        status: DeploymentStatus.Failed,
        metadata: {
          failureCategory: 'rpc',
          failureOperatorAction: 'retry',
          retryableFailure: true,
          recoveredFromFailure: true,
        },
        createdAt: new Date('2018-11-12T09:05:00.000Z'),
      },
      {
        id: 'dep-escalation-3',
        status: DeploymentStatus.Failed,
        metadata: {
          failureCategory: 'approval',
          failureOperatorAction: 'review-approval',
          retryableFailure: false,
        },
        createdAt: new Date('2018-11-12T09:10:00.000Z'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getFailureEscalationSummary()).resolves.toEqual({
      failedDeployments: 3,
      escalationRequired: 2,
      retryableFailures: 2,
      unresolvedEscalations: 2,
      attentionActions: 2,
      byAction: [
        expect.objectContaining({
          operatorAction: 'inspect-rpc',
          attentionLevel: 'critical',
        }),
        expect.objectContaining({
          operatorAction: 'retry',
          attentionLevel: 'steady',
        }),
        expect.objectContaining({
          operatorAction: 'review-approval',
          attentionLevel: 'critical',
        }),
      ],
      byFailureCategory: [
        {
          category: 'approval',
          deploymentCount: 1,
          escalationRequired: 1,
          unresolvedEscalations: 1,
        },
        {
          category: 'rpc',
          deploymentCount: 2,
          escalationRequired: 1,
          unresolvedEscalations: 1,
        },
      ],
      buckets: [
        {
          bucket: 'critical',
          deploymentCount: 2,
          operatorActions: ['inspect-rpc', 'review-approval'],
        },
        {
          bucket: 'steady',
          deploymentCount: 1,
          operatorActions: ['retry'],
        },
      ],
    });
  });

  it('summarizes worker capacity by environment', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-capacity-1',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        attemptCount: 1,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-11-13T09:00:00.000Z'),
      },
      {
        id: 'dep-capacity-2',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        attemptCount: 0,
        metadata: {
          approvalStatus: 'pending',
        },
        createdAt: new Date('2018-11-13T09:05:00.000Z'),
      },
      {
        id: 'dep-capacity-3',
        status: DeploymentStatus.Pending,
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        attemptCount: 0,
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-11-13T09:10:00.000Z'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.getWorkerCapacitySummary()).resolves.toEqual({
      pendingDeployments: 3,
      readyForWorker: 2,
      waitingForApproval: 1,
      activeRetries: 1,
      productionReadyForWorker: 1,
      byEnvironment: [
        {
          environment: 'production',
          pendingDeployments: 2,
          readyForWorker: 1,
          waitingForApproval: 1,
          activeRetries: 1,
          attentionLevel: 'approval-bound',
        },
        {
          environment: 'staging',
          pendingDeployments: 1,
          readyForWorker: 1,
          waitingForApproval: 0,
          activeRetries: 0,
          attentionLevel: 'drainable',
        },
      ],
      byNetwork: [
        {
          network: 'mainnet',
          pendingDeployments: 2,
          readyForWorker: 1,
          waitingForApproval: 1,
        },
        {
          network: 'rinkeby',
          pendingDeployments: 1,
          readyForWorker: 1,
          waitingForApproval: 0,
        },
      ],
      buckets: [
        {
          bucket: 'approval-bound',
          deploymentCount: 2,
          environments: ['production'],
        },
        {
          bucket: 'drainable',
          deploymentCount: 1,
          environments: ['staging'],
        },
      ],
    });
  });

  it('keeps failure guidance absent for healthy summaries', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-13b',
        releaseId: 'rel-13b',
        contractName: 'TreasuryVault',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Ready,
        currentStep: 'await-broadcast',
        attemptCount: 0,
        requestedBy: 'release-operator',
        approvedBy: 'release-manager',
        metadata: {
          approvalStatus: 'approved',
        },
        createdAt: new Date('2018-10-02T09:30:00-05:00'),
        updatedAt: new Date('2018-10-02T09:31:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    await expect(service.listSummaries()).resolves.toEqual([
      expect.objectContaining({
        id: 'dep-13b',
        failureCategory: null,
        failureOperatorAction: null,
      }),
    ]);
  });

  it('lists pending approvals in oldest-first queue order', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-approval-1',
        releaseId: 'rel-approval-1',
        contractName: 'TreasuryVault',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Pending,
        currentStep: null,
        metadata: {
          approvalStatus: 'pending',
        },
        approvalRequestedAt: new Date('2018-09-18T08:10:00-05:00'),
        approvalExpiresAt: new Date('2018-09-18T08:55:00-05:00'),
        createdAt: new Date('2018-09-18T08:10:00-05:00'),
      },
      {
        id: 'dep-approval-2',
        releaseId: 'rel-approval-2',
        contractName: 'RewardsVault',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Pending,
        currentStep: null,
        metadata: {
          approvalStatus: 'pending',
          approvedWithOverride: true,
        },
        approvalRequestedAt: new Date('2018-09-18T08:25:00-05:00'),
        approvalExpiresAt: new Date('2018-09-18T08:45:00-05:00'),
        createdAt: new Date('2018-09-18T08:25:00-05:00'),
      },
      {
        id: 'dep-approval-3',
        releaseId: 'rel-approval-3',
        contractName: 'CanaryVault',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Development,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Pending,
        currentStep: null,
        metadata: {
          approvalStatus: 'not-required',
        },
        createdAt: new Date('2018-09-18T08:30:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-18T08:40:00-05:00').getTime());

    await expect(service.listApprovalQueue(10)).resolves.toEqual([
      expect.objectContaining({
        deploymentId: 'dep-approval-2',
        approvedWithOverride: true,
        waitingMinutes: 15,
        expiresInMinutes: 5,
        priority: 'high',
      }),
      expect.objectContaining({
        deploymentId: 'dep-approval-1',
        waitingMinutes: 30,
        expiresInMinutes: 15,
        approvalStatus: 'pending',
        priority: 'high',
        approvalAgeBand: 'aging',
      }),
    ]);
    expect(repository.find).toHaveBeenCalledWith({
      where: {
        status: DeploymentStatus.Pending,
      },
      order: {
        approvalRequestedAt: 'ASC',
        createdAt: 'ASC',
      },
      take: 10,
    });

    Date.now = realDateNow;
  });

  it('marks expired approvals inside the queue summary', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-approval-expired',
        releaseId: 'rel-approval-expired',
        contractName: 'TreasuryVault',
        requestedBy: 'release-operator',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Pending,
        currentStep: 'waiting-approval',
        metadata: {
          approvalStatus: 'pending',
        },
        approvalRequestedAt: new Date('2018-09-18T07:20:00-05:00'),
        approvalExpiresAt: new Date('2018-09-18T07:40:00-05:00'),
        createdAt: new Date('2018-09-18T07:20:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-18T08:00:00-05:00').getTime());

    await expect(service.listApprovalQueue()).resolves.toEqual([
      expect.objectContaining({
        deploymentId: 'dep-approval-expired',
        approvalStatus: 'expired',
        requestExpired: true,
        expiresInMinutes: -20,
        priority: 'critical',
        approvalAgeBand: 'stale',
      }),
    ]);

    Date.now = realDateNow;
  });

  it('keeps normal queue items behind urgent approvals', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'dep-approval-normal',
        releaseId: 'rel-approval-normal',
        contractName: 'TreasuryVault',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Staging,
        network: TargetNetwork.Rinkeby,
        status: DeploymentStatus.Pending,
        currentStep: null,
        metadata: {
          approvalStatus: 'pending',
        },
        approvalRequestedAt: new Date('2018-09-18T08:35:00-05:00'),
        approvalExpiresAt: new Date('2018-09-18T09:20:00-05:00'),
        createdAt: new Date('2018-09-18T08:35:00-05:00'),
      },
      {
        id: 'dep-approval-urgent',
        releaseId: 'rel-approval-urgent',
        contractName: 'RewardsVault',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
        status: DeploymentStatus.Pending,
        currentStep: null,
        metadata: {
          approvalStatus: 'pending',
        },
        approvalRequestedAt: new Date('2018-09-18T08:25:00-05:00'),
        approvalExpiresAt: new Date('2018-09-18T08:43:00-05:00'),
        createdAt: new Date('2018-09-18T08:25:00-05:00'),
      },
    ] as DeploymentRequestEntity[]);

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-18T08:38:00-05:00').getTime());

    await expect(service.listApprovalQueue()).resolves.toEqual([
      expect.objectContaining({
        deploymentId: 'dep-approval-urgent',
        priority: 'high',
        requiresAttention: true,
      }),
      expect.objectContaining({
        deploymentId: 'dep-approval-normal',
        priority: 'normal',
        requiresAttention: false,
      }),
    ]);

    Date.now = realDateNow;
  });

  it('builds deployment health from coordinator heartbeat and snapshot state', async () => {
    const deployment = {
      id: 'dep-14',
      releaseId: 'rel-14',
      contractName: 'TreasuryVault',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      status: DeploymentStatus.Broadcasting,
      currentStep: 'submitted-to-network',
      signedTransactionHash: '0xbeef',
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    deploymentCoordinator.readBroadcastHeartbeat = jest.fn().mockResolvedValue(1536330000000);
    deploymentCoordinator.snapshot = jest.fn().mockResolvedValue({
      phase: 'broadcasting',
      reservedNonce: 12,
      renewalCount: 2,
      renewedAt: 1536330000500,
    });

    await expect(service.getHealth('dep-14')).resolves.toEqual(
      expect.objectContaining({
        deploymentId: 'dep-14',
        snapshotPhase: 'broadcasting',
        hasReservedNonce: true,
        hasSignedTransaction: true,
        activitySource: 'heartbeat',
        lagBucket: 'fresh',
        renewalCount: 2,
        renewedAt: 1536330000500,
        hasActiveRenewal: true,
      }),
    );
  });

  it('reports delayed broadcast lag from snapshot activity when heartbeat is older', async () => {
    const deployment = {
      id: 'dep-14b',
      releaseId: 'rel-14b',
      contractName: 'RewardsVault',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      status: DeploymentStatus.Broadcasting,
      currentStep: 'submitted-to-network',
      signedTransactionHash: '0xbeef',
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    deploymentCoordinator.readBroadcastHeartbeat = jest.fn().mockResolvedValue(1537382100000);
    deploymentCoordinator.snapshot = jest.fn().mockResolvedValue({
      phase: 'broadcasting',
      broadcastedAt: 1537382160000,
      reservedNonce: 4,
    });

    const realDateNow = Date.now;
    Date.now = jest.fn(() => 1537382230000);

    await expect(service.getHealth('dep-14b')).resolves.toEqual(
      expect.objectContaining({
        activitySource: 'snapshot',
        activityLagMs: 70000,
        lagBucket: 'delayed',
      }),
    );

    Date.now = realDateNow;
  });

  it('marks renewal visibility false when the last renewal is already stale', async () => {
    const deployment = {
      id: 'dep-14c',
      releaseId: 'rel-14c',
      contractName: 'RewardsVault',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      status: DeploymentStatus.Ready,
      currentStep: 'await-broadcast',
      signedTransactionHash: '0xbeef',
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    deploymentCoordinator.readBroadcastHeartbeat = jest.fn().mockResolvedValue(1537382100000);
    deploymentCoordinator.snapshot = jest.fn().mockResolvedValue({
      phase: 'ready',
      readyAt: 1537382100000,
      renewalCount: 1,
      renewedAt: 1537382000000,
    });

    const realDateNow = Date.now;
    Date.now = jest.fn(() => 1537382230000);

    await expect(service.getHealth('dep-14c')).resolves.toEqual(
      expect.objectContaining({
        renewalCount: 1,
        hasActiveRenewal: false,
      }),
    );

    Date.now = realDateNow;
  });

  it('looks up the most recent nonce lease for a deployment', async () => {
    repository.findOne.mockResolvedValue({
      id: 'dep-15',
      releaseId: 'rel-15',
      status: DeploymentStatus.Ready,
    } as DeploymentRequestEntity);
    nonceAllocator.findLeaseByDeploymentId = jest.fn().mockResolvedValue({
      deploymentId: 'dep-15',
      nonce: 14,
    });

    await expect(service.getNonceLease('dep-15')).resolves.toEqual({
      deploymentId: 'dep-15',
      nonce: 14,
    });
    expect(nonceAllocator.findLeaseByDeploymentId).toHaveBeenCalledWith('dep-15');
  });

  it('lists nonce leases with wallet and network filters', async () => {
    nonceAllocator.listRecentLeases = jest.fn().mockResolvedValue([
      {
        deploymentId: 'dep-16',
        walletAddress: '0xabc',
      },
    ]);

    await expect(
      service.listNonceLeases('0xabc', TargetNetwork.Rinkeby, 12),
    ).resolves.toEqual([
      {
        deploymentId: 'dep-16',
        walletAddress: '0xabc',
      },
    ]);
    expect(nonceAllocator.listRecentLeases).toHaveBeenCalledWith(
      '0xabc',
      TargetNetwork.Rinkeby,
      12,
    );
  });

  it('reviews retry eligibility for failed deployments', async () => {
    repository.findOne.mockResolvedValue({
      id: 'dep-17',
      status: DeploymentStatus.Failed,
      attemptCount: 2,
      metadata: {
        failureCategory: 'rpc',
        failureOperatorAction: 'inspect-rpc',
        retryableFailure: true,
      },
    } as DeploymentRequestEntity);

    await expect(service.getRetryReview('dep-17')).resolves.toEqual({
      deploymentId: 'dep-17',
      status: DeploymentStatus.Failed,
      attemptCount: 2,
      maxAttempts: 4,
      retryAllowed: true,
      reason: 'retry budget remains',
      failureCategory: 'rpc',
      operatorAction: 'inspect-rpc',
      retryBlockedByPolicy: false,
    });
  });

  it('marks retry review as exhausted when attempts hit the cap', async () => {
    repository.findOne.mockResolvedValue({
      id: 'dep-18',
      status: DeploymentStatus.Failed,
      attemptCount: 4,
      metadata: {
        failureCategory: 'rpc',
        failureOperatorAction: 'inspect-rpc',
        retryableFailure: true,
      },
    } as DeploymentRequestEntity);

    await expect(service.getRetryReview('dep-18')).resolves.toEqual({
      deploymentId: 'dep-18',
      status: DeploymentStatus.Failed,
      attemptCount: 4,
      maxAttempts: 4,
      retryAllowed: false,
      reason: 'retry budget exhausted',
      failureCategory: 'rpc',
      operatorAction: 'inspect-rpc',
      retryBlockedByPolicy: false,
    });
  });

  it('surfaces policy-blocked retries in the review response', async () => {
    repository.findOne.mockResolvedValue({
      id: 'dep-18b',
      status: DeploymentStatus.Failed,
      attemptCount: 1,
      metadata: {
        failureCategory: 'approval',
        failureOperatorAction: 'review-approval',
        retryableFailure: false,
      },
    } as DeploymentRequestEntity);

    await expect(service.getRetryReview('dep-18b')).resolves.toEqual({
      deploymentId: 'dep-18b',
      status: DeploymentStatus.Failed,
      attemptCount: 1,
      maxAttempts: 4,
      retryAllowed: false,
      reason: 'retry blocked by failure policy',
      failureCategory: 'approval',
      operatorAction: 'review-approval',
      retryBlockedByPolicy: true,
    });
  });

  it('returns an approval snapshot for pending manual approvals', async () => {
    repository.findOne.mockResolvedValue({
      id: 'dep-approval-snapshot',
      environment: DeploymentEnvironment.Staging,
      metadata: {
        approvalStatus: 'pending',
        approvedWithOverride: false,
      },
      approvedAt: null,
      approvedBy: null,
      approvalRequestedAt: new Date('2018-09-19T12:00:00-05:00'),
      approvalExpiresAt: new Date('2018-09-19T12:45:00-05:00'),
      createdAt: new Date('2018-09-19T12:00:00-05:00'),
      approvalOverrideReason: null,
    } as DeploymentRequestEntity);

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-19T12:10:00-05:00').getTime());

    await expect(service.getApprovalSnapshot('dep-approval-snapshot')).resolves.toEqual(
      expect.objectContaining({
        deploymentId: 'dep-approval-snapshot',
        approvalRequired: true,
        approvalStatus: 'pending',
        canPrepare: false,
        expiresInMinutes: 35,
        waitingMinutes: 10,
      }),
    );

    Date.now = realDateNow;
  });

  it('reports expired approvals as not ready for preparation', async () => {
    repository.findOne.mockResolvedValue({
      id: 'dep-approval-expired-snapshot',
      environment: DeploymentEnvironment.Production,
      metadata: {
        approvalStatus: 'pending',
      },
      approvedAt: null,
      approvedBy: null,
      approvalRequestedAt: new Date('2018-09-19T07:45:00-05:00'),
      approvalExpiresAt: new Date('2018-09-19T08:05:00-05:00'),
      createdAt: new Date('2018-09-19T07:45:00-05:00'),
      approvalOverrideReason: null,
    } as DeploymentRequestEntity);

    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-09-19T08:20:00-05:00').getTime());

    await expect(
      service.getApprovalSnapshot('dep-approval-expired-snapshot'),
    ).resolves.toEqual(
      expect.objectContaining({
        approvalStatus: 'expired',
        canPrepare: false,
        expiresInMinutes: -15,
      }),
    );

    Date.now = realDateNow;
  });

  it('returns a prepare-ready approval snapshot after approval', async () => {
    repository.findOne.mockResolvedValue({
      id: 'dep-approval-approved-snapshot',
      environment: DeploymentEnvironment.Production,
      metadata: {
        approvalStatus: 'approved',
        approvedWithOverride: true,
      },
      approvedAt: new Date('2018-09-19T15:02:00-05:00'),
      approvedBy: 'release-manager',
      approvalRequestedAt: new Date('2018-09-19T14:55:00-05:00'),
      approvalExpiresAt: new Date('2018-09-19T15:15:00-05:00'),
      createdAt: new Date('2018-09-19T14:55:00-05:00'),
      approvalOverrideReason: 'late hotfix train',
    } as DeploymentRequestEntity);

    await expect(
      service.getApprovalSnapshot('dep-approval-approved-snapshot'),
    ).resolves.toEqual(
      expect.objectContaining({
        approvalStatus: 'approved',
        approvedWithOverride: true,
        overrideReasonRecorded: true,
        canPrepare: true,
        approvedBy: 'release-manager',
      }),
    );
  });

  it('stores null requested gas fields when no override was supplied', async () => {
    const input = {
      releaseId: 'rel-plain',
      contractName: 'TreasuryVault',
      requestedBy: 'platform-release',
      environment: DeploymentEnvironment.Development,
      network: TargetNetwork.Rinkeby,
      constructorArgs: { owner: '0x123' },
    };
    const saved = {
      ...input,
      id: 'dep-plain',
      metadata: {
        approvalStatus: 'not-required',
        gasOverridesApplied: false,
        gasBudgetSource: 'network-default',
        requestedGasLimit: null,
        requestedGasPrice: null,
      },
      status: DeploymentStatus.Pending,
    };

    repository.create.mockReturnValue(saved as DeploymentRequestEntity);
    repository.save.mockResolvedValue(saved as DeploymentRequestEntity);

    await expect(service.createRequest(input)).resolves.toMatchObject({
      metadata: expect.objectContaining({
        gasOverridesApplied: false,
        requestedGasLimit: null,
        requestedGasPrice: null,
      }),
    });
  });
});
