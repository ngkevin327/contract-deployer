import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeploymentService } from './deployment.service';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';

describe('DeploymentService', () => {
  let service: DeploymentService;
  let repository: jest.Mocked<Repository<DeploymentRequestEntity>>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        DeploymentService,
        {
          provide: getRepositoryToken(DeploymentRequestEntity),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => {
              if (key === 'runtime.maxAttempts') {
                return 4;
              }

              return undefined;
            }),
          },
        },
      ],
    }).compile();

    service = module.get(DeploymentService);
    repository = module.get(getRepositoryToken(DeploymentRequestEntity));
  });

  it('persists requests as pending', async () => {
    const input = {
      releaseId: 'rel-1',
      contractName: 'TreasuryVault',
      requestedBy: 'platform-release',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      constructorArgs: { owner: '0x123' },
    };
    const saved = { ...input, id: 'dep-1', metadata: null, status: DeploymentStatus.Pending };

    repository.create.mockReturnValue(saved as DeploymentRequestEntity);
    repository.save.mockResolvedValue(saved as DeploymentRequestEntity);

    await expect(service.createRequest(input)).resolves.toMatchObject({
      id: 'dep-1',
      status: DeploymentStatus.Pending,
    });
  });

  it('advances deployments to ready through validation', async () => {
    const deployment = {
      id: 'dep-2',
      status: DeploymentStatus.Pending,
      attemptCount: 0,
      currentStep: null,
      failureReason: null,
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value);

    await expect(service.markReady('dep-2')).resolves.toMatchObject({
      status: DeploymentStatus.Ready,
      currentStep: 'await-broadcast',
    });
  });

  it('records the failure reason when a deployment fails', async () => {
    const deployment = {
      id: 'dep-3',
      status: DeploymentStatus.Ready,
      attemptCount: 0,
      currentStep: 'await-broadcast',
      failureReason: null,
    } as DeploymentRequestEntity;
    repository.findOne.mockResolvedValue(deployment);
    repository.save.mockImplementation(async (value) => value);

    await expect(service.markFailed('dep-3', 'gas estimate rejected')).resolves.toMatchObject({
      status: DeploymentStatus.Failed,
      failureReason: 'gas estimate rejected',
      attemptCount: 1,
    });
  });

  it('requeues failed deployments while attempts remain', async () => {
    const deployment = {
      id: 'dep-4',
      status: DeploymentStatus.Failed,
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
    });
  });
});
