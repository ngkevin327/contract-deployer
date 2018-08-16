import { Injectable } from '@nestjs/common';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';

@Injectable()
export class DeploymentOrchestrator {
  constructor(private readonly deploymentService: DeploymentService) {}

  async prepareForBroadcast(id: string): Promise<DeploymentRequestEntity> {
    return this.deploymentService.markReady(id);
  }

  async recordBroadcast(id: string, txHash: string): Promise<DeploymentRequestEntity> {
    return this.deploymentService.updateMetadata(id, {
      txHash,
      broadcastedAt: new Date().toISOString(),
      phase: 'broadcasted',
    });
  }

  async recordConfirmation(id: string, blockNumber: number): Promise<DeploymentRequestEntity> {
    const deployment = await this.deploymentService.updateMetadata(id, {
      confirmedAt: new Date().toISOString(),
      confirmedBlockNumber: blockNumber,
      phase: 'confirmed',
    });

    return this.deploymentService.transitionStatus(
      deployment,
      DeploymentStatus.Confirming,
      DeploymentStatus.Succeeded,
      'confirmed-on-chain',
    );
  }

  async failDeployment(id: string, reason: string): Promise<DeploymentRequestEntity> {
    return this.deploymentService.markFailed(id, reason);
  }
}
