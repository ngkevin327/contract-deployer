import { Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface BroadcastSnapshot {
  phase?: string;
  txHash?: string;
  blockNumber?: number;
  readyAt?: number;
  broadcastedAt?: number;
  confirmedAt?: number;
  lastHeartbeatAt?: number;
  renewedAt?: number;
  renewalCount?: number;
  nonceLeaseId?: string;
  reservedNonce?: number;
}

@Injectable()
export class RedisDeploymentCoordinator {
  private readonly redisClient: Redis.Redis;

  constructor() {
    this.redisClient = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
  }

  async claimBroadcastWindow(deployment: DeploymentRequestEntity): Promise<boolean> {
    const key = this.buildLockKey(deployment.id);
    const now = Date.now();
    const result = await this.redisClient.set(
      key,
      String(now),
      'EX',
      60,
      'NX',
    );

    if (result === 'OK') {
      await this.persistStatus(deployment.id, {
        phase: 'claimed',
        lastHeartbeatAt: now,
        renewedAt: now,
        renewalCount: 0,
      }, 3600);
    }

    return result === 'OK';
  }

  async extendBroadcastWindow(deploymentId: string): Promise<void> {
    const now = Date.now();
    await this.redisClient.expire(this.buildLockKey(deploymentId), 60);
    await this.redisClient.hincrby(this.buildStatusKey(deploymentId), 'renewalCount', 1);
    await this.persistStatus(deploymentId, {
      renewedAt: now,
      lastHeartbeatAt: now,
    }, 3600);
  }

  async readBroadcastHeartbeat(deploymentId: string): Promise<number | null> {
    const value = await this.redisClient.get(this.buildLockKey(deploymentId));

    if (!value) {
      return null;
    }

    return Number(value);
  }

  async markReadyForBroadcast(deploymentId: string, leaseId: string, reservedNonce: number): Promise<void> {
    await this.persistStatus(deploymentId, {
      phase: 'ready',
      readyAt: Date.now(),
      nonceLeaseId: leaseId,
      reservedNonce,
    }, 3600);
  }

  async markBroadcastStarted(deploymentId: string, txHash: string): Promise<void> {
    await this.persistStatus(deploymentId, {
      phase: 'broadcasting',
      broadcastedAt: Date.now(),
      txHash,
    }, 3600);
  }

  async markConfirmationSeen(deploymentId: string, blockNumber: number): Promise<void> {
    await this.persistStatus(deploymentId, {
      phase: 'confirmed',
      confirmedAt: Date.now(),
      blockNumber,
    }, 3600);
  }

  async markWorkerHeartbeat(deploymentId: string): Promise<void> {
    const now = Date.now();
    await this.redisClient.set(
      this.buildLockKey(deploymentId),
      String(now),
      'EX',
      60,
    );
    await this.persistStatus(deploymentId, {
      lastHeartbeatAt: now,
    }, 3600);
  }

  async snapshot(deploymentId: string): Promise<BroadcastSnapshot> {
    const snapshot = await this.redisClient.hgetall(this.buildStatusKey(deploymentId));

    if (!snapshot) {
      return {};
    }

    return Object.keys(snapshot).reduce((parsed, key) => {
      const value = snapshot[key];

      if (!value) {
        return parsed;
      }

      return {
        ...parsed,
        [key]: this.parseSnapshotValue(key, value),
      };
    }, {} as BroadcastSnapshot);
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

  private async persistStatus(
    deploymentId: string,
    status: Record<string, string | number>,
    ttlSeconds: number,
  ): Promise<void> {
    const payload = Object.keys(status).reduce<string[]>((entries, key) => {
      const value = status[key];

      if (value === undefined || value === null) {
        return entries;
      }

      entries.push(key, String(value));
      return entries;
    }, []);

    if (!payload.length) {
      return;
    }

    await this.redisClient.hset(this.buildStatusKey(deploymentId), ...payload);
    await this.redisClient.expire(this.buildStatusKey(deploymentId), ttlSeconds);
  }

  private parseSnapshotValue(key: string, value: string): string | number {
    if ([
      'readyAt',
      'broadcastedAt',
      'confirmedAt',
      'blockNumber',
      'reservedNonce',
      'lastHeartbeatAt',
      'renewedAt',
      'renewalCount',
    ].includes(key)) {
      return Number(value);
    }

    return value;
  }
}
