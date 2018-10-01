import { DeploymentRequestEntity } from './deployment-request.entity';

export interface DeploymentCompletion {
  deploymentId: string;
  completedAt: string | null;
  confirmedBlockNumber: number | null;
  finalPhase: 'confirmed' | 'failed' | 'unknown';
  signerKeyId: string | null;
  releaseId: string | null;
}

export function toDeploymentCompletion(
  deployment: DeploymentRequestEntity,
): DeploymentCompletion {
  const metadata = deployment.metadata || {};

  return {
    deploymentId: deployment.id,
    completedAt:
      typeof metadata.confirmedAt === 'string'
        ? metadata.confirmedAt
        : deployment.updatedAt
          ? deployment.updatedAt.toISOString()
          : null,
    confirmedBlockNumber:
      typeof metadata.confirmedBlockNumber === 'number'
        ? metadata.confirmedBlockNumber
        : null,
    finalPhase:
      typeof metadata.phase === 'string' && metadata.phase === 'confirmed'
        ? 'confirmed'
        : deployment.status === 'failed'
          ? 'failed'
          : 'unknown',
    signerKeyId: deployment.signerKeyId || null,
    releaseId: deployment.releaseId || null,
  };
}
