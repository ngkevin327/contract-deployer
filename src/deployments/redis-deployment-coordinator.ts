import { Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { DeploymentRequestEntity } from './deployment-request.entity';

@Injectable()
export class RedisDeploymentCoordinator {
  private readonly redisClient: Redis.Redis;

  constructor() {
    this.redisClient = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
  }

  async claimBroadcastWindow(deployment: DeploymentRequestEntity): Promise<boolean> {
    const key = this.buildLockKey(deployment.id);
    const result = await this.redisClient.set(
      key,
      String(Date.now()),
      'EX',
      60,
      'NX',
    );

    return result === 'OK';
  }

  async extendBroadcastWindow(deploymentId: string): Promise<void> {
    await this.redisClient.expire(this.buildLockKey(deploymentId), 60);
  }

  async readBroadcastHeartbeat(deploymentId: string): Promise<number | null> {
    const value = await this.redisClient.get(this.buildLockKey(deploymentId));

    if (!value) {
      return null;
    }

    return Number(value);
  }

  async markBroadcastStarted(deploymentId: string, txHash: string): Promise<void> {
    await this.redisClient.hset(
      this.buildStatusKey(deploymentId),
      'broadcastedAt',
      String(Date.now()),
      'txHash',
      txHash,
    );
    await this.redisClient.expire(this.buildStatusKey(deploymentId), 3600);
  }

  async markConfirmationSeen(deploymentId: string, blockNumber: number): Promise<void> {
    await this.redisClient.hset(
      this.buildStatusKey(deploymentId),
      'confirmedAt',
      String(Date.now()),
      'blockNumber',
      String(blockNumber),
    );
    await this.redisClient.expire(this.buildStatusKey(deploymentId), 3600);
  }

  async markWorkerHeartbeat(deploymentId: string): Promise<void> {
    await this.redisClient.set(
      this.buildLockKey(deploymentId),
      String(Date.now()),
      'EX',
      60,
    );
  }

  async snapshot(deploymentId: string): Promise<Record<string, string>> {
    const snapshot = await this.redisClient.hgetall(this.buildStatusKey(deploymentId));

    return snapshot || {};
  }

  async releaseBroadcastWindow(deploymentId: string): Promise<void> {
    await this.redisClient.del(this.buildLockKey(deploymentId));
    await this.redisClient.del(this.buildStatusKey(deploymentId));
  }

  private buildLockKey(deploymentId: string): string {
    return `deployment:${deploymentId}:broadcast-lock`;
  }

  private buildStatusKey(deploymentId: string): string {
    return `deployment:${deploymentId}:broadcast-status`;
  }
}
