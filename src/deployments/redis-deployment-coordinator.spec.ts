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

  it('parses numeric snapshot fields into numbers', async () => {
    const coordinator = Object.create(RedisDeploymentCoordinator.prototype) as RedisDeploymentCoordinator;
    (coordinator as any).redisClient = {
      hgetall: jest.fn().mockResolvedValue({
        phase: 'confirmed',
        blockNumber: '8123',
        confirmedAt: '1534950000000',
        lastHeartbeatAt: '1534950001000',
      }),
    };

    await expect(coordinator.snapshot('dep-22')).resolves.toEqual({
      phase: 'confirmed',
      blockNumber: 8123,
      confirmedAt: 1534950000000,
      lastHeartbeatAt: 1534950001000,
    });
  });
});
