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
  gasBudgetSource: string | null;
  requestedGasPrice: string | null;
  digestFingerprint: string | null;
  failureCategory: string | null;
  failureOperatorAction: string | null;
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
  const gasBudgetSource =
    deployment.metadata && typeof deployment.metadata.gasBudgetSource === 'string'
      ? deployment.metadata.gasBudgetSource
      : null;
  const requestedGasPrice =
    deployment.metadata && typeof deployment.metadata.requestedGasPrice === 'string'
      ? deployment.metadata.requestedGasPrice
      : null;
  const digestFingerprint =
    deployment.metadata && typeof deployment.metadata.digestFingerprint === 'string'
      ? deployment.metadata.digestFingerprint
      : null;
  const failureCategory =
    deployment.metadata && typeof deployment.metadata.failureCategory === 'string'
      ? deployment.metadata.failureCategory
      : null;
  const failureOperatorAction =
    deployment.metadata && typeof deployment.metadata.failureOperatorAction === 'string'
      ? deployment.metadata.failureOperatorAction
      : null;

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
    gasBudgetSource,
    requestedGasPrice,
    digestFingerprint,
    failureCategory,
    failureOperatorAction,
    createdAt: deployment.createdAt,
    updatedAt: deployment.updatedAt,
  };
}
