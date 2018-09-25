import { normalizeListDeploymentsQuery } from './deployment-query-normalizer';

describe('normalizeListDeploymentsQuery', () => {
  it('normalizes string flags and limits', () => {
    expect(
      normalizeListDeploymentsQuery({
        requestedBy: 'release-operator',
        includeFailures: 'true' as any,
        limit: '25' as any,
      }),
    ).toEqual({
      requestedBy: 'release-operator',
      includeFailures: true,
      limit: 25,
    });
  });

  it('keeps boolean flags intact', () => {
    expect(
      normalizeListDeploymentsQuery({
        includeFailures: false,
        limit: 10,
      }),
    ).toEqual({
      includeFailures: false,
      limit: 10,
    });
  });

  it('treats omitted flags as false while leaving other filters alone', () => {
    expect(
      normalizeListDeploymentsQuery({
        environment: 'staging' as any,
      }),
    ).toEqual({
      environment: 'staging',
      includeFailures: false,
      limit: undefined,
    });
  });
});
