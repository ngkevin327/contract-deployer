import { Injectable } from '@nestjs/common';
import { DeploymentAuditService } from './deployment-audit.service';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';

@Injectable()
export class DeploymentOrchestrator {
  constructor(
    private readonly deploymentService: DeploymentService,
    private readonly deploymentAuditService: DeploymentAuditService,
  ) {}

  async prepareForBroadcast(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.deploymentService.markReady(id);
    await this.deploymentAuditService.record(deployment, 'deployment.ready', {
      currentStep: deployment.currentStep,
      signerKeyId: deployment.signerKeyId,
    });
    return deployment;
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
    const deployment = await this.deploymentService.markFailed(id, reason);
    await this.deploymentAuditService.record(deployment, 'deployment.failed', {
      reason,
      attemptCount: deployment.attemptCount,
    });
    return deployment;
  }
}
