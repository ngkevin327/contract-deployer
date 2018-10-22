import { ListDeploymentsQuery } from './dto/list-deployments-query.dto';

export function normalizeListDeploymentsQuery(query: ListDeploymentsQuery): ListDeploymentsQuery {
  return {
    ...query,
    approvalStatus:
      typeof query.approvalStatus === 'string'
        ? query.approvalStatus.trim().toLowerCase()
        : query.approvalStatus,
    approvedWithOverride:
      query.approvedWithOverride === true ||
      String(query.approvedWithOverride).toLowerCase() === 'true',
    failureCategory:
      typeof query.failureCategory === 'string'
        ? query.failureCategory.trim().toLowerCase()
        : query.failureCategory,
    failureOperatorAction:
      typeof query.failureOperatorAction === 'string'
        ? query.failureOperatorAction.trim().toLowerCase()
        : query.failureOperatorAction,
    signerKeyId:
      typeof query.signerKeyId === 'string'
        ? query.signerKeyId.trim()
        : query.signerKeyId,
    includeFailures:
      query.includeFailures === true ||
      String(query.includeFailures).toLowerCase() === 'true',
    limit:
      typeof query.limit === 'string'
        ? Number(query.limit)
        : query.limit,
  };
}
