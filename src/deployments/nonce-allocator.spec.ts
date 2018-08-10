import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TargetNetwork } from './dto/create-deployment-request.dto';
import { NonceAllocator } from './nonce-allocator';
import { NonceLeaseEntity } from './nonce-lease.entity';

describe('NonceAllocator', () => {
  let allocator: NonceAllocator;
  let repository: jest.Mocked<Repository<NonceLeaseEntity>>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        NonceAllocator,
        {
          provide: getRepositoryToken(NonceLeaseEntity),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
          },
        },
      ],
    }).compile();

    allocator = module.get(NonceAllocator);
    repository = module.get(getRepositoryToken(NonceLeaseEntity));
  });

  it('allocates the next nonce after the active lease', async () => {
    repository.findOne.mockResolvedValue({ nonce: 6 } as NonceLeaseEntity);
    repository.create.mockImplementation((value) => value as NonceLeaseEntity);
    repository.save.mockImplementation(async (value) => value as NonceLeaseEntity);

    await expect(
      allocator.reserve('dep-1', '0xabc', TargetNetwork.Rinkeby, 45),
    ).resolves.toMatchObject({
      nonce: 7,
      walletAddress: '0xabc',
    });
  });
});
