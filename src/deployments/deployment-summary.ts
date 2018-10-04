import { DeploymentRequestEntity } from './deployment-request.entity';
import {
  readApprovalStatus,
  readDigestFingerprint,
  readFailureCategory,
  readFailureOperatorAction,
  readGasBudgetSource,
  readRequestedGasPrice,
} from './deployment-metadata';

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
    approvalStatus: readApprovalStatus(deployment),
    gasBudgetSource: readGasBudgetSource(deployment),
    requestedGasPrice: readRequestedGasPrice(deployment),
    digestFingerprint: readDigestFingerprint(deployment),
    failureCategory: readFailureCategory(deployment),
    failureOperatorAction: readFailureOperatorAction(deployment),
    createdAt: deployment.createdAt,
    updatedAt: deployment.updatedAt,
  };
}
