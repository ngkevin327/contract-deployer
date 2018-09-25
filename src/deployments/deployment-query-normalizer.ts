import { ListDeploymentsQuery } from './dto/list-deployments-query.dto';

export function normalizeListDeploymentsQuery(query: ListDeploymentsQuery): ListDeploymentsQuery {
  return {
    ...query,
    includeFailures:
      query.includeFailures === true ||
      String(query.includeFailures).toLowerCase() === 'true',
    limit:
      typeof query.limit === 'string'
        ? Number(query.limit)
        : query.limit,
  };
}
