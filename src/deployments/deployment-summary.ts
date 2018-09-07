import { DeploymentRequestEntity } from './deployment-request.entity';

export interface DeploymentSummary {
  id: string;
  releaseId: string;
  contractName: string;
  environment: string;
  network: string;
  status: string;
  currentStep: string | null;
  attemptCount: number;
  requestedBy: string;
  approvedBy: string | null;
  approvalStatus: string;
  createdAt: Date;
  updatedAt: Date;
}

export function toDeploymentSummary(
  deployment: DeploymentRequestEntity,
): DeploymentSummary {
  const approvalStatus =
    deployment.metadata && typeof deployment.metadata.approvalStatus === 'string'
      ? deployment.metadata.approvalStatus
      : 'unknown';

  return {
    id: deployment.id,
    releaseId: deployment.releaseId,
    contractName: deployment.contractName,
    environment: deployment.environment,
    network: deployment.network,
    status: deployment.status,
    currentStep: deployment.currentStep,
    attemptCount: deployment.attemptCount,
    requestedBy: deployment.requestedBy,
    approvedBy: deployment.approvedBy,
    approvalStatus,
    createdAt: deployment.createdAt,
    updatedAt: deployment.updatedAt,
  };
}
