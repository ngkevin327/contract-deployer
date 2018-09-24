import { RedisDeploymentCoordinator } from './redis-deployment-coordinator';

describe('RedisDeploymentCoordinator', () => {
  it('builds stable lock keys for broadcast windows', () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;

    expect((coordinator as any).buildLockKey('dep-22')).toBe('deployment:dep-22:broadcast-lock');
  });

  it('builds stable status keys for broadcast snapshots', () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;

    expect((coordinator as any).buildStatusKey('dep-22')).toBe('deployment:dep-22:broadcast-status');
  });

  it('returns an empty snapshot without redis state', async () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;
    (coordinator as any).redisClient = {
      hgetall: jest.fn().mockResolvedValue(null),
    };

    await expect(coordinator.snapshot('dep-22')).resolves.toEqual({});
  });

  it('stores ready snapshots with lease context', async () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;
    const hset = jest.fn().mockResolvedValue(4);
    const expire = jest.fn().mockResolvedValue(1);
    (coordinator as any).redisClient = {
      hset,
      expire,
    };

    await coordinator.markReadyForBroadcast('dep-22', 'lease-22', 9);

    expect(hset).toHaveBeenCalledWith(
      'deployment:dep-22:broadcast-status',
      'phase',
      'ready',
      'readyAt',
      expect.any(String),
      'nonceLeaseId',
      'lease-22',
      'reservedNonce',
      '9',
    );
    expect(expire).toHaveBeenCalledWith('deployment:dep-22:broadcast-status', 3600);
  });

  it('seeds renewal metadata when a broadcast window is first claimed', async () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;
    const set = jest.fn().mockResolvedValue('OK');
    const hset = jest.fn().mockResolvedValue(4);
    const expire = jest.fn().mockResolvedValue(1);
    (coordinator as any).redisClient = {
      set,
      hset,
      expire,
    };

    await expect(
      coordinator.claimBroadcastWindow({
        id: 'dep-21',
      } as any),
    ).resolves.toBe(true);

    expect(hset).toHaveBeenCalledWith(
      'deployment:dep-21:broadcast-status',
      'phase',
      'claimed',
      'lastHeartbeatAt',
      expect.any(String),
      'renewedAt',
      expect.any(String),
      'renewalCount',
      '0',
    );
  });

  it('tracks lock renewals in the status snapshot', async () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;
    const expire = jest.fn().mockResolvedValue(1);
    const hincrby = jest.fn().mockResolvedValue(2);
    const hset = jest.fn().mockResolvedValue(2);
    (coordinator as any).redisClient = {
      expire,
      hincrby,
      hset,
    };

    await coordinator.extendBroadcastWindow('dep-23');

    expect(expire).toHaveBeenCalledWith('deployment:dep-23:broadcast-lock', 60);
    expect(hincrby).toHaveBeenCalledWith(
      'deployment:dep-23:broadcast-status',
      'renewalCount',
      1,
    );
    expect(hset).toHaveBeenCalledWith(
      'deployment:dep-23:broadcast-status',
      'renewedAt',
      expect.any(String),
      'lastHeartbeatAt',
      expect.any(String),
    );
    expect(expire).toHaveBeenCalledWith('deployment:dep-23:broadcast-status', 3600);
  });

  it('parses numeric snapshot fields into numbers', async () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;
    (coordinator as any).redisClient = {
      hgetall: jest.fn().mockResolvedValue({
        phase: 'confirmed',
        blockNumber: '8123',
        confirmedAt: '1534950000000',
        lastHeartbeatAt: '1534950001000',
        renewedAt: '1534950002000',
        renewalCount: '3',
      }),
    };

    await expect(coordinator.snapshot('dep-22')).resolves.toEqual({
      phase: 'confirmed',
      blockNumber: 8123,
      confirmedAt: 1534950000000,
      lastHeartbeatAt: 1534950001000,
      renewedAt: 1534950002000,
      renewalCount: 3,
    });
  });

  it('keeps lease ids as strings while parsing snapshot counters', async () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;
    (coordinator as any).redisClient = {
      hgetall: jest.fn().mockResolvedValue({
        phase: 'ready',
        readyAt: '1534950000000',
        nonceLeaseId: 'lease-44',
        reservedNonce: '17',
      }),
    };

    await expect(coordinator.snapshot('dep-44')).resolves.toEqual({
      phase: 'ready',
      readyAt: 1534950000000,
      nonceLeaseId: 'lease-44',
      reservedNonce: 17,
    });
  });

  it('parses broadcast timestamps without mutating tx hashes', async () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;
    (coordinator as any).redisClient = {
      hgetall: jest.fn().mockResolvedValue({
        phase: 'broadcasting',
        txHash: '0xbeef',
        broadcastedAt: '1534950005000',
      }),
    };

    await expect(coordinator.snapshot('dep-45')).resolves.toEqual({
      phase: 'broadcasting',
      txHash: '0xbeef',
      broadcastedAt: 1534950005000,
    });
  });

  it('writes heartbeat timestamps into both the lock and snapshot state', async () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;
    const set = jest.fn().mockResolvedValue('OK');
    const hset = jest.fn().mockResolvedValue(1);
    const expire = jest.fn().mockResolvedValue(1);
    (coordinator as any).redisClient = {
      set,
      hset,
      expire,
    };

    await coordinator.markWorkerHeartbeat('dep-46');

    expect(set).toHaveBeenCalledWith(
      'deployment:dep-46:broadcast-lock',
      expect.any(String),
      'EX',
      60,
    );
    expect(hset).toHaveBeenCalledWith(
      'deployment:dep-46:broadcast-status',
      'lastHeartbeatAt',
      expect.any(String),
    );
  });

  it('releases both lock and status keys when a broadcast window closes', async () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;
    const del = jest.fn().mockResolvedValue(2);
    (coordinator as any).redisClient = {
      del,
    };

    await coordinator.releaseBroadcastWindow('dep-47');

    expect(del).toHaveBeenCalledWith('deployment:dep-47:broadcast-lock');
    expect(del).toHaveBeenCalledWith('deployment:dep-47:broadcast-status');
  });
});
