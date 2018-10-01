import { Injectable } from '@nestjs/common';
import { DeploymentAuditService } from './deployment-audit.service';
import { toDeploymentCompletion } from './deployment-completion';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';
import { RedisDeploymentCoordinator } from './redis-deployment-coordinator';

@Injectable()
export class DeploymentOrchestrator {
  constructor(
    private readonly deploymentService: DeploymentService,
    private readonly deploymentAuditService: DeploymentAuditService,
    private readonly deploymentCoordinator: RedisDeploymentCoordinator,
  ) {}

  async prepareForBroadcast(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.deploymentService.markReady(id);
    const nonceLeaseId =
      deployment.metadata && typeof deployment.metadata.nonceLeaseId === 'string'
        ? deployment.metadata.nonceLeaseId
        : 'unknown';
    const reservedNonce =
      deployment.metadata && typeof deployment.metadata.reservedNonce === 'number'
        ? deployment.metadata.reservedNonce
        : -1;
    await this.deploymentCoordinator.markReadyForBroadcast(
      deployment.id,
      nonceLeaseId,
      reservedNonce,
    );
    await this.deploymentAuditService.record(deployment, 'deployment.ready', {
      currentStep: deployment.currentStep,
      signerKeyId: deployment.signerKeyId,
    });
    return deployment;
  }

  async recordBroadcast(id: string, txHash: string): Promise<DeploymentRequestEntity> {
    await this.deploymentCoordinator.markWorkerHeartbeat(id);
    const deployment = await this.deploymentService.recordBroadcastProgress(id, txHash);
    await this.deploymentCoordinator.markBroadcastStarted(id, txHash);
    await this.deploymentAuditService.record(deployment, 'deployment.broadcasted', {
      txHash,
      currentStep: deployment.currentStep,
    });
    return deployment;
  }

  async recordConfirmation(id: string, blockNumber: number): Promise<DeploymentRequestEntity> {
    const confirming = await this.deploymentService.beginConfirmation(id, blockNumber);
    await this.deploymentCoordinator.markConfirmationSeen(id, blockNumber);
    await this.deploymentAuditService.record(confirming, 'deployment.confirming', {
      blockNumber,
      currentStep: confirming.currentStep,
    });
    const deployment = await this.deploymentService.updateMetadata(id, {
      confirmedAt: new Date().toISOString(),
      confirmedBlockNumber: blockNumber,
      phase: 'confirmed',
      confirmationStartedAt:
        confirming.metadata && typeof confirming.metadata.confirmationStartedAt === 'string'
          ? confirming.metadata.confirmationStartedAt
          : undefined,
    });

    const succeeded = await this.deploymentService.transitionStatus(
      deployment,
      DeploymentStatus.Confirming,
      DeploymentStatus.Succeeded,
      'confirmed-on-chain',
    );
    const completion = toDeploymentCompletion(succeeded);
    await this.deploymentAuditService.record(succeeded, 'deployment.succeeded', {
      blockNumber,
      currentStep: succeeded.currentStep,
      completedAt: completion.completedAt,
      finalPhase: completion.finalPhase,
      signerKeyId: completion.signerKeyId,
      releaseId: completion.releaseId,
    });
    return succeeded;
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
