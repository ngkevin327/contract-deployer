import { buildEnvironmentActivitySummary } from './environment-activity-summary';

describe('buildEnvironmentActivitySummary', () => {
  it('summarizes activity by deployment environment', () => {
    expect(
      buildEnvironmentActivitySummary([
        {
          id: 'dep-1',
          releaseId: 'rel-1',
          environment: 'production',
          network: 'mainnet',
          status: 'pending',
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          id: 'dep-2',
          releaseId: 'rel-1',
          environment: 'production',
          network: 'mainnet',
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
          },
        },
        {
          id: 'dep-3',
          releaseId: 'rel-2',
          environment: 'staging',
          network: 'rinkeby',
          status: 'ready',
          metadata: {
            approvalStatus: 'approved',
          },
        },
        {
          id: 'dep-4',
          releaseId: 'rel-3',
          environment: 'staging',
          network: 'kovan',
          status: 'failed',
          metadata: {
            failureCategory: 'approval',
          },
        },
      ] as any),
    ).toEqual({
      environments: [
        {
          environment: 'production',
          deploymentCount: 2,
          activeDeployments: 1,
          failedDeployments: 1,
          awaitingApproval: 1,
          releases: ['rel-1'],
          networks: ['mainnet'],
          failureCategories: ['rpc'],
        },
        {
          environment: 'staging',
          deploymentCount: 2,
          activeDeployments: 1,
          failedDeployments: 1,
          awaitingApproval: 0,
          releases: ['rel-2', 'rel-3'],
          networks: ['kovan', 'rinkeby'],
          failureCategories: ['approval'],
        },
      ],
    });
  });

  it('returns an empty environment list when no deployments were provided', () => {
    expect(buildEnvironmentActivitySummary([] as any)).toEqual({
      environments: [],
    });
  });

  it('keeps duplicate release ids and failure categories unique within each environment', () => {
    expect(
      buildEnvironmentActivitySummary([
        {
          id: 'dep-10',
          releaseId: 'rel-10',
          environment: 'staging',
          network: 'rinkeby',
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
          },
        },
        {
          id: 'dep-11',
          releaseId: 'rel-10',
          environment: 'staging',
          network: 'rinkeby',
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
          },
        },
      ] as any),
    ).toEqual({
      environments: [
        {
          environment: 'staging',
          deploymentCount: 2,
          activeDeployments: 0,
          failedDeployments: 2,
          awaitingApproval: 0,
          releases: ['rel-10'],
          networks: ['rinkeby'],
          failureCategories: ['rpc'],
        },
      ],
    });
  });
});
