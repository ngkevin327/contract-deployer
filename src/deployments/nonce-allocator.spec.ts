import { Repository } from 'typeorm';
import { TargetNetwork } from './dto/create-deployment-request.dto';
import { NonceAllocator } from './nonce-allocator';
import { NonceLeaseEntity } from './nonce-lease.entity';

describe('NonceAllocator', () => {
  let allocator: NonceAllocator;
  let repository: jest.Mocked<Repository<NonceLeaseEntity>>;

  beforeEach(() => {
    repository = {
      create: jest.fn(),
      save: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
    } as unknown as jest.Mocked<Repository<NonceLeaseEntity>>;
    allocator = new NonceAllocator(repository);
  });

  it('allocates the next nonce after the active lease', async () => {
    repository.update.mockResolvedValue({ affected: 0 } as any);
    repository.findOne
      .mockResolvedValueOnce({ nonce: 6 } as NonceLeaseEntity);
    repository.create.mockImplementation((value) => value as NonceLeaseEntity);
    repository.save.mockImplementation(async (value) => value as NonceLeaseEntity);

    await expect(
      allocator.reserve('dep-1', '0xabc', TargetNetwork.Rinkeby, 45),
    ).resolves.toMatchObject({
      nonce: 7,
      walletAddress: '0xabc',
    });
  });

  it('releases expired leases before allocating a new nonce', async () => {
    repository.update.mockResolvedValue({ affected: 1 } as any);
    repository.findOne
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ nonce: 4 } as NonceLeaseEntity);
    repository.create.mockImplementation((value) => value as NonceLeaseEntity);
    repository.save.mockImplementation(async (value) => value as NonceLeaseEntity);

    await expect(
      allocator.reserve('dep-2', '0xabc', TargetNetwork.Rinkeby, 60),
    ).resolves.toMatchObject({
      nonce: 5,
    });
    expect(repository.update).toHaveBeenCalledWith(
      expect.objectContaining({
        walletAddress: '0xabc',
        network: TargetNetwork.Rinkeby,
        released: false,
      }),
      { released: true },
    );
  });

  it('starts at zero when the wallet has never held a lease', async () => {
    repository.update.mockResolvedValue({ affected: 0 } as any);
    repository.findOne
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined);
    repository.create.mockImplementation((value) => value as NonceLeaseEntity);
    repository.save.mockImplementation(async (value) => value as NonceLeaseEntity);

    await expect(
      allocator.reserve('dep-3', '0xdef', TargetNetwork.Kovan, 45),
    ).resolves.toMatchObject({
      nonce: 0,
      network: TargetNetwork.Kovan,
    });
  });
});
