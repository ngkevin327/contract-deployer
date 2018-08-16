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

    if (deployment.signedTransactionHash) {
      steps.push({
        name: 'wait-for-chain-finality',
        required: true,
        details: {
          txHash: deployment.signedTransactionHash,
        },
      });
    }

    steps.push({
      name: 'release-nonce-lease',
      required: true,
      details: {
        deploymentId: deployment.id,
      },
    });

    if (deployment.metadata?.broadcastArtifactBucket) {
      steps.push({
        name: 'archive-broadcast-artifacts',
        required: false,
        details: {
          bucket: deployment.metadata.broadcastArtifactBucket,
        },
      });
    }

    steps.push({
      name: 'emit-rollback-audit',
      required: true,
      details: {
        requestedBy: deployment.requestedBy,
        releaseId: deployment.releaseId,
      },
    });

    return steps;
  }
}
