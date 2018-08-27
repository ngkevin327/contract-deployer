import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeploymentOrchestrator } from './deployment-orchestrator';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';
import { RedisDeploymentCoordinator } from './redis-deployment-coordinator';

@Injectable()
export class StaleDeploymentRecovery {
  constructor(
    private readonly deploymentService: DeploymentService,
    private readonly deploymentOrchestrator: DeploymentOrchestrator,
    private readonly deploymentCoordinator: RedisDeploymentCoordinator,
    private readonly configService: ConfigService,
  ) {}

  async recover(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.deploymentService.getRequestById(id);

    if (![DeploymentStatus.Validating, DeploymentStatus.Ready, DeploymentStatus.Broadcasting].includes(deployment.status)) {
      return deployment;
    }

    const heartbeat = await this.deploymentCoordinator.readBroadcastHeartbeat(deployment.id);
    const snapshot = await this.deploymentCoordinator.snapshot(deployment.id);
    const threshold = this.getThresholdForStatus(deployment.status);

    if (heartbeat && (Date.now() - heartbeat) < threshold) {
      return deployment;
    }

    if (deployment.status === DeploymentStatus.Ready && snapshot.phase === 'claimed') {
      return deployment;
    }

    if (
      deployment.status === DeploymentStatus.Broadcasting &&
      snapshot.phase === 'confirmed' &&
      typeof snapshot.confirmedAt === 'number' &&
      (Date.now() - snapshot.confirmedAt) < threshold
    ) {
      return deployment;
    }

    await this.deploymentCoordinator.releaseBroadcastWindow(deployment.id);
    return this.deploymentOrchestrator.failDeployment(
      deployment.id,
      `stale ${deployment.status} heartbeat exceeded ${threshold}ms recovery threshold`,
    );
  }

  async recoverMany(ids: string[]): Promise<DeploymentRequestEntity[]> {
    const recovered: DeploymentRequestEntity[] = [];

    for (const id of ids) {
      recovered.push(await this.recover(id));
    }

    return recovered;
  }

  private getThresholdForStatus(status: DeploymentStatus): number {
    if (status === DeploymentStatus.Validating) {
      return this.configService.get<number>('runtime.staleValidationThresholdMs') || 60000;
    }

    if (status === DeploymentStatus.Broadcasting) {
      return this.configService.get<number>('runtime.staleBroadcastThresholdMs') || 180000;
    }

    return this.configService.get<number>('runtime.staleReadyThresholdMs') || 90000;
  }
}
