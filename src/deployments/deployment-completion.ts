import { readConfirmationStartedAt, readMetadataDate, readPhase } from './deployment-metadata';
import { DeploymentStatus } from './deployment-request.entity';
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
  const phase = readPhase(deployment);
  const confirmedAt = readMetadataDate(deployment, 'confirmedAt');
  const confirmationStartedAt = readConfirmationStartedAt(deployment);

  return {
    deploymentId: deployment.id,
    completedAt: readCompletedAt(deployment, confirmedAt),
    confirmedBlockNumber: readConfirmedBlockNumber(deployment),
    finalPhase: resolveFinalPhase(deployment, phase, confirmedAt, confirmationStartedAt),
    signerKeyId: deployment.signerKeyId || null,
    releaseId: deployment.releaseId || null,
  };
}

function readCompletedAt(
  deployment: DeploymentRequestEntity,
  confirmedAt: Date | null,
): string | null {
  if (confirmedAt) {
    return confirmedAt.toISOString();
  }

  if (deployment.status === DeploymentStatus.Failed && deployment.updatedAt) {
    return deployment.updatedAt.toISOString();
  }

  return null;
}

function readConfirmedBlockNumber(deployment: DeploymentRequestEntity): number | null {
  return deployment.metadata && typeof deployment.metadata.confirmedBlockNumber === 'number'
    ? deployment.metadata.confirmedBlockNumber
    : null;
}

function resolveFinalPhase(
  deployment: DeploymentRequestEntity,
  phase: string | null,
  confirmedAt: Date | null,
  confirmationStartedAt: Date | null,
): DeploymentCompletion['finalPhase'] {
  if (
    phase === 'confirmed' &&
    (deployment.status === DeploymentStatus.Succeeded
      || Boolean(confirmedAt)
      || deployment.status === DeploymentStatus.Failed)
  ) {
    return 'confirmed';
  }

  if (deployment.status === DeploymentStatus.Failed) {
    return 'failed';
  }

  if (
    deployment.status === DeploymentStatus.Succeeded &&
    (Boolean(confirmedAt) || Boolean(confirmationStartedAt))
  ) {
    return 'confirmed';
  }

  return 'unknown';
}
