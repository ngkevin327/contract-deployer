import { ListDeploymentsQuery } from './dto/list-deployments-query.dto';

export function normalizeListDeploymentsQuery(query: ListDeploymentsQuery): ListDeploymentsQuery {
  return {
    ...query,
    approvalStatus:
      typeof query.approvalStatus === 'string'
        ? query.approvalStatus.trim().toLowerCase()
        : query.approvalStatus,
    includeFailures:
      query.includeFailures === true ||
      String(query.includeFailures).toLowerCase() === 'true',
    limit:
      typeof query.limit === 'string'
        ? Number(query.limit)
        : query.limit,
  };
}
