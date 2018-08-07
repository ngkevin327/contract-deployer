import { Test } from '@nestjs/testing';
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
});
