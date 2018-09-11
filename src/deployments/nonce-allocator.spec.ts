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
      find: jest.fn(),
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

  it('lists recent nonce leases with timing summaries', async () => {
    repository.find.mockResolvedValue([
      {
        id: 'lease-1',
        deploymentId: 'dep-1',
        network: TargetNetwork.Rinkeby,
        walletAddress: '0xabc',
        nonce: 7,
        expiresAt: new Date('2018-09-11T10:00:00-05:00'),
        createdAt: new Date('2018-09-11T09:58:30-05:00'),
        released: false,
      },
    ] as NonceLeaseEntity[]);

    await expect(
      allocator.listRecentLeases('0xabc', TargetNetwork.Rinkeby, 10),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'lease-1',
        nonce: 7,
        walletAddress: '0xabc',
      }),
    ]);
    expect(repository.find).toHaveBeenCalledWith({
      where: {
        walletAddress: '0xabc',
        network: TargetNetwork.Rinkeby,
      },
      order: {
        createdAt: 'DESC',
      },
      take: 10,
    });
  });

  it('finds the latest lease for a deployment id', async () => {
    repository.findOne.mockResolvedValue({
      id: 'lease-2',
      deploymentId: 'dep-2',
      network: TargetNetwork.Mainnet,
      walletAddress: '0xdef',
      nonce: 3,
      expiresAt: new Date('2018-09-11T11:00:00-05:00'),
      createdAt: new Date('2018-09-11T10:59:00-05:00'),
      released: false,
    } as NonceLeaseEntity);

    await expect(allocator.findLeaseByDeploymentId('dep-2')).resolves.toEqual(
      expect.objectContaining({
        id: 'lease-2',
        deploymentId: 'dep-2',
        nonce: 3,
      }),
    );
  });
});
