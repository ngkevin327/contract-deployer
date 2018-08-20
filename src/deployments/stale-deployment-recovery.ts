import { Injectable } from '@nestjs/common';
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
  ) {}

  async recover(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.deploymentService.getRequestById(id);

    if (![DeploymentStatus.Validating, DeploymentStatus.Ready, DeploymentStatus.Broadcasting].includes(deployment.status)) {
      return deployment;
    }

    const heartbeat = await this.deploymentCoordinator.readBroadcastHeartbeat(deployment.id);

    if (heartbeat && (Date.now() - heartbeat) < 90000) {
      return deployment;
    }

    await this.deploymentCoordinator.releaseBroadcastWindow(deployment.id);
    return this.deploymentOrchestrator.failDeployment(
      deployment.id,
      'stale deployment heartbeat exceeded recovery threshold',
    );
  }

  async recoverMany(ids: string[]): Promise<DeploymentRequestEntity[]> {
    const recovered: DeploymentRequestEntity[] = [];

    for (const id of ids) {
      recovered.push(await this.recover(id));
    }

    return recovered;
  }
}
