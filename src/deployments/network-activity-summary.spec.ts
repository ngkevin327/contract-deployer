import { buildNetworkActivitySummary } from './network-activity-summary';

describe('buildNetworkActivitySummary', () => {
  it('summarizes deployment activity by network', () => {
    expect(
      buildNetworkActivitySummary([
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
          releaseId: 'rel-2',
          environment: 'production',
          network: 'mainnet',
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
          },
        },
        {
          id: 'dep-3',
          releaseId: 'rel-3',
          environment: 'staging',
          network: 'rinkeby',
          status: 'ready',
          metadata: {},
        },
        {
          id: 'dep-4',
          releaseId: 'rel-3',
          environment: 'staging',
          network: 'rinkeby',
          status: 'failed',
          metadata: {
            failureCategory: 'approval',
          },
        },
      ] as any),
    ).toEqual({
      networks: [
        {
          network: 'mainnet',
          deploymentCount: 2,
          activeDeployments: 1,
          failedDeployments: 1,
          awaitingApproval: 1,
          environments: ['production'],
          releases: ['rel-1', 'rel-2'],
          failureCategories: ['rpc'],
        },
        {
          network: 'rinkeby',
          deploymentCount: 2,
          activeDeployments: 1,
          failedDeployments: 1,
          awaitingApproval: 0,
          environments: ['staging'],
          releases: ['rel-3'],
          failureCategories: ['approval'],
        },
      ],
    });
  });

  it('returns an empty network list when no deployments were provided', () => {
    expect(buildNetworkActivitySummary([] as any)).toEqual({
      networks: [],
    });
  });

  it('keeps duplicate release ids and failure categories unique per network', () => {
    expect(
      buildNetworkActivitySummary([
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
          environment: 'production',
          network: 'rinkeby',
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
          },
        },
      ] as any),
    ).toEqual({
      networks: [
        {
          network: 'rinkeby',
          deploymentCount: 2,
          activeDeployments: 0,
          failedDeployments: 2,
          awaitingApproval: 0,
          environments: ['production', 'staging'],
          releases: ['rel-10'],
          failureCategories: ['rpc'],
        },
      ],
    });
  });
});
