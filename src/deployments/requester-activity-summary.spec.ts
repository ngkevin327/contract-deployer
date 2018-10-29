import { buildRequesterActivitySummary } from './requester-activity-summary';

describe('buildRequesterActivitySummary', () => {
  it('summarizes deployment activity by requester', () => {
    expect(
      buildRequesterActivitySummary([
        {
          id: 'dep-1',
          requestedBy: 'platform-release',
          environment: 'production',
          network: 'mainnet',
          status: 'pending',
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          id: 'dep-2',
          requestedBy: 'platform-release',
          environment: 'production',
          network: 'mainnet',
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
          },
        },
        {
          id: 'dep-3',
          requestedBy: 'growth-tools',
          environment: 'staging',
          network: 'rinkeby',
          status: 'ready',
          metadata: {},
        },
      ] as any),
    ).toEqual({
      requesters: [
        {
          requestedBy: 'growth-tools',
          deploymentCount: 1,
          activeDeployments: 1,
          failedDeployments: 0,
          awaitingApproval: 0,
          environments: ['staging'],
          networks: ['rinkeby'],
          failureCategories: [],
        },
        {
          requestedBy: 'platform-release',
          deploymentCount: 2,
          activeDeployments: 1,
          failedDeployments: 1,
          awaitingApproval: 1,
          environments: ['production'],
          networks: ['mainnet'],
          failureCategories: ['rpc'],
        },
      ],
    });
  });

  it('returns an empty requester list when no deployments were provided', () => {
    expect(buildRequesterActivitySummary([] as any)).toEqual({
      requesters: [],
    });
  });

  it('keeps duplicate failure categories unique per requester', () => {
    expect(
      buildRequesterActivitySummary([
        {
          id: 'dep-10',
          requestedBy: 'platform-release',
          environment: 'staging',
          network: 'rinkeby',
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
          },
        },
        {
          id: 'dep-11',
          requestedBy: 'platform-release',
          environment: 'production',
          network: 'mainnet',
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
          },
        },
      ] as any),
    ).toEqual({
      requesters: [
        {
          requestedBy: 'platform-release',
          deploymentCount: 2,
          activeDeployments: 0,
          failedDeployments: 2,
          awaitingApproval: 0,
          environments: ['production', 'staging'],
          networks: ['mainnet', 'rinkeby'],
          failureCategories: ['rpc'],
        },
      ],
    });
  });
});
