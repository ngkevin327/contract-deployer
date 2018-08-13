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
});
