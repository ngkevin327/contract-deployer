import { Injectable } from '@nestjs/common';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface RollbackStep {
  name: string;
  required: boolean;
  details: Record<string, unknown>;
}

@Injectable()
export class RollbackPlanBuilder {
  build(deployment: DeploymentRequestEntity): RollbackStep[] {
    const steps: RollbackStep[] = [];
    const metadata = deployment.metadata || {};
    const nonceLeaseId = typeof metadata.nonceLeaseId === 'string' ? metadata.nonceLeaseId : null;
    const reservedNonce = typeof metadata.reservedNonce === 'number' ? metadata.reservedNonce : null;
    const approvalStatus = typeof metadata.approvalStatus === 'string' ? metadata.approvalStatus : 'unknown';
    const txHash = deployment.signedTransactionHash
      || (typeof metadata.txHash === 'string' ? metadata.txHash : null);

    if (txHash) {
      steps.push({
        name: 'wait-for-chain-finality',
        required: true,
        details: {
          txHash,
          network: deployment.network,
        },
      });
    }

    steps.push({
      name: 'release-nonce-lease',
      required: true,
      details: {
        deploymentId: deployment.id,
        nonceLeaseId,
        reservedNonce,
      },
    });

    if (approvalStatus === 'approved' && deployment.approvedBy) {
      steps.push({
        name: 'notify-approval-chain',
        required: false,
        details: {
          approvedBy: deployment.approvedBy,
          approvalRequestedAt: deployment.approvalRequestedAt,
          approvedAt: deployment.approvedAt,
        },
      });
    }

    if (deployment.status === 'broadcasting' || deployment.status === 'confirming' || txHash) {
      steps.push({
        name: 'clear-broadcast-snapshot',
        required: true,
        details: {
          deploymentId: deployment.id,
          currentStep: deployment.currentStep,
          txHash,
        },
      });
    }

    if (deployment.metadata?.broadcastArtifactBucket) {
      steps.push({
        name: 'archive-broadcast-artifacts',
        required: false,
        details: {
          bucket: deployment.metadata.broadcastArtifactBucket,
        },
      });
    }

    if (deployment.signerKeyId || deployment.metadata?.signerAlgorithm) {
      steps.push({
        name: 'reconcile-signer-session',
        required: false,
        details: {
          signerKeyId: deployment.signerKeyId,
          signerAlgorithm: deployment.metadata?.signerAlgorithm,
          signedTransactionHash: deployment.signedTransactionHash,
          releaseId: deployment.releaseId,
          environment: deployment.environment,
        },
      });
    }

    if (deployment.attemptCount > 0) {
      steps.push({
        name: 'capture-retry-context',
        required: false,
        details: {
          attemptCount: deployment.attemptCount,
          gasPrice: deployment.gasPrice,
          gasLimit: deployment.gasLimit,
          lastFailureReason: deployment.failureReason,
        },
      });
    }

    steps.push({
      name: 'emit-rollback-audit',
      required: true,
      details: {
        requestedBy: deployment.requestedBy,
        releaseId: deployment.releaseId,
        environment: deployment.environment,
        network: deployment.network,
      },
    });

    return steps;
  }
}
