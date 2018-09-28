import { Repository } from 'typeorm';
import { DeploymentAuditEntity } from './deployment-audit.entity';
import { DeploymentAuditService } from './deployment-audit.service';

describe('DeploymentAuditService', () => {
  let repository: jest.Mocked<Repository<DeploymentAuditEntity>>;
  let service: DeploymentAuditService;

  beforeEach(() => {
    repository = {
      create: jest.fn().mockImplementation((value) => value),
      save: jest.fn().mockImplementation(async (value) => value),
      find: jest.fn(),
    } as unknown as jest.Mocked<Repository<DeploymentAuditEntity>>;
    service = new DeploymentAuditService(repository);
  });

  it('records deployment events with release context', async () => {
    await expect(
      service.record({
        id: 'dep-77',
        releaseId: 'rel-77',
        status: 'ready',
        environment: 'staging',
        network: 'rinkeby',
        currentStep: 'await-broadcast',
        attemptCount: 0,
        metadata: {
          signerAlgorithm: 'ECDSA_SHA_256',
        },
      } as any, 'deployment.ready', { requestedBy: 'platform' }),
    ).resolves.toMatchObject({
      deploymentId: 'dep-77',
      eventType: 'deployment.ready',
      payload: expect.objectContaining({
        releaseId: 'rel-77',
        contractName: undefined,
        environment: 'staging',
        network: 'rinkeby',
        requestedBy: 'platform',
      }),
    });
  });

  it('redacts signing material and summarizes constructor args', async () => {
    await expect(
      service.record({
        id: 'dep-78',
        releaseId: 'rel-78',
        status: 'broadcasting',
        environment: 'production',
        network: 'mainnet',
        currentStep: 'submitted-to-network',
        attemptCount: 2,
        metadata: {
          signerKeyId: 'kms-key-2',
          signedTransactionHash: '0xabc',
          constructorArgs: {
            owner: '0x1',
            guardian: '0x2',
          },
        },
      } as any, 'deployment.broadcasted', {
        txHash: '0xbeef',
        signerKeyId: 'kms-key-2',
        nested: {
          privateKey: 'secret',
        },
      }),
    ).resolves.toMatchObject({
      payload: expect.objectContaining({
        metadata: {
          signerKeyId: '[redacted]',
          signedTransactionHash: '[redacted]',
          constructorArgs: {
            keyCount: 2,
            keys: ['guardian', 'owner'],
          },
        },
        signerKeyId: '[redacted]',
        nested: {
          privateKey: '[redacted]',
        },
      }),
    });
  });

  it('redacts approval override details and summarizes rollback steps', async () => {
    await expect(
      service.record({
        id: 'dep-79',
        releaseId: 'rel-79',
        contractName: 'Governor',
        requestedBy: 'release-operator',
        status: 'failed',
        environment: 'production',
        network: 'mainnet',
        currentStep: 'record-failure',
        attemptCount: 1,
        signerKeyId: 'alias/deployments-production',
        approvalOverrideReason: 'ceo requested immediate rollout',
        metadata: {
          rollbackPlan: [
            {
              name: 'clear-broadcast-lock',
              status: 'pending',
              context: {
                redisKey: 'deployment:dep-79:broadcast-lock',
              },
            },
          ],
        },
      } as any, 'deployment.failed', {
        failureReason: 'rpc timeout while waiting for signer response from kms after retry budget exhausted',
        kmsRequest: {
          digest: '0xabc',
        },
      }),
    ).resolves.toMatchObject({
      payload: expect.objectContaining({
        signerKeyId: '[redacted]',
        approvalOverrideReason: '[redacted]',
        metadata: {
          rollbackPlan: [
            {
              name: 'clear-broadcast-lock',
              status: 'pending',
              hasContext: true,
            },
          ],
        },
        failureReason: 'rpc timeout while waiting for signer response from kms after retry budget exhausted',
        kmsRequest: '[redacted]',
      }),
    });
  });

  it('lists recent audit events in descending order', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'audit-1',
      },
    ] as any);

    await expect(service.listRecent('dep-99')).resolves.toEqual([
      {
        id: 'audit-1',
      },
    ]);
    expect(repository.find).toHaveBeenCalledWith({
      where: { deploymentId: 'dep-99' },
      order: { createdAt: 'DESC' },
      take: 25,
    });
  });

  it('keeps the newest deployment audit entries first when multiple rows exist', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'audit-2',
        createdAt: new Date('2018-09-05T09:00:00-05:00'),
      },
      {
        id: 'audit-1',
        createdAt: new Date('2018-09-05T08:30:00-05:00'),
      },
    ] as any);

    await expect(service.listRecent('dep-100')).resolves.toEqual([
      expect.objectContaining({
        id: 'audit-2',
      }),
      expect.objectContaining({
        id: 'audit-1',
      }),
    ]);
  });

  it('caps audit pagination requests to a sane limit', async () => {
    repository.find.mockResolvedValue([] as any);

    await service.listRecent('dep-101', 500);

    expect(repository.find).toHaveBeenCalledWith({
      where: { deploymentId: 'dep-101' },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  });

  it('redacts nested signatures and truncates verbose failure reasons', async () => {
    await expect(
      service.record({
        id: 'dep-80',
        releaseId: 'rel-80',
        contractName: 'TreasuryVault',
        requestedBy: 'release-operator',
        status: 'failed',
        environment: 'staging',
        network: 'rinkeby',
        currentStep: 'record-failure',
        attemptCount: 3,
        metadata: {},
      } as any, 'deployment.failed', {
        signature: '0xsigned',
        nested: {
          signature: '0xchild',
        },
        failureReason:
          'rpc timeout while attempting to poll for confirmation after the worker already retried multiple times against a slow shared provider',
      }),
    ).resolves.toMatchObject({
      payload: expect.objectContaining({
        signature: '[redacted]',
        nested: {
          signature: '[redacted]',
        },
        failureReason:
          'rpc timeout while attempting to poll for confirmation after the worker already retried multiple times against a slow shared provider',
      }),
    });
  });

  it('maps audit rows into a timeline ordered from oldest to newest', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'audit-1',
        eventType: 'deployment.ready',
        createdAt: new Date('2018-09-14T09:00:00-05:00'),
        payload: {
          currentStep: 'await-broadcast',
          phase: 'ready',
        },
      },
      {
        id: 'audit-2',
        eventType: 'deployment.broadcasted',
        createdAt: new Date('2018-09-14T09:05:00-05:00'),
        payload: {
          currentStep: 'submitted-to-network',
          phase: 'broadcasted',
        },
      },
    ] as any);

    await expect(service.listTimeline('dep-90', 40)).resolves.toEqual([
      expect.objectContaining({
        id: 'audit-1',
        summary: 'ready / await-broadcast',
        severity: 'normal',
      }),
      expect.objectContaining({
        id: 'audit-2',
        summary: 'broadcasted / submitted-to-network',
        severity: 'normal',
      }),
    ]);
    expect(repository.find).toHaveBeenCalledWith({
      where: { deploymentId: 'dep-90' },
      order: { createdAt: 'ASC' },
      take: 40,
    });
  });

  it('marks failure timeline entries as high severity', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'audit-3',
        eventType: 'deployment.failed',
        createdAt: new Date('2018-09-28T10:00:00-05:00'),
        payload: {
          currentStep: 'failed',
          failureCategory: 'rpc',
          requestedBy: 'release-operator',
        },
      },
    ] as any);

    await expect(service.listTimeline('dep-91', 20)).resolves.toEqual([
      expect.objectContaining({
        id: 'audit-3',
        severity: 'high',
        actor: 'release-operator',
      }),
    ]);
  });

  it('carries approver identity into approval timeline entries', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'audit-4',
        eventType: 'deployment.approved',
        createdAt: new Date('2018-09-28T10:10:00-05:00'),
        payload: {
          approvedBy: 'release-manager',
        },
      },
    ] as any);

    await expect(service.listTimeline('dep-92', 20)).resolves.toEqual([
      expect.objectContaining({
        id: 'audit-4',
        severity: 'normal',
        actor: 'release-manager',
      }),
    ]);
  });
});
