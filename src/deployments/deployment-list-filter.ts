import {
  readApprovalStatus,
  readFailureCategory,
  readFailureOperatorAction,
  readMetadataBoolean,
} from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { ListDeploymentsQuery } from './dto/list-deployments-query.dto';

export function filterDeployments(
  deployments: DeploymentRequestEntity[],
  query: ListDeploymentsQuery,
): DeploymentRequestEntity[] {
  return deployments.filter((deployment) => matchesDeploymentFilter(deployment, query));
}

export function matchesDeploymentFilter(
  deployment: DeploymentRequestEntity,
  query: ListDeploymentsQuery,
): boolean {
  if (!query.includeFailures && deployment.status === DeploymentStatus.Failed) {
    return false;
  }

  if (query.approvalStatus && readApprovalStatus(deployment) !== query.approvalStatus) {
    return false;
  }

  if (
    query.approvedWithOverride &&
    readMetadataBoolean(deployment, 'approvedWithOverride') !== true
  ) {
    return false;
  }

  if (query.failureCategory && readFailureCategory(deployment) !== query.failureCategory) {
    return false;
  }

  if (
    query.failureOperatorAction &&
    readFailureOperatorAction(deployment) !== query.failureOperatorAction
  ) {
    return false;
  }

  if (query.signerKeyId && deployment.signerKeyId !== query.signerKeyId) {
    return false;
  }

  return true;
}
