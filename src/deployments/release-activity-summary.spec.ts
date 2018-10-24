import { buildReleaseActivitySummary } from './release-activity-summary';

describe('buildReleaseActivitySummary', () => {
  it('summarizes deployment activity by release id', () => {
    expect(
      buildReleaseActivitySummary([
        {
          id: 'dep-1',
          releaseId: 'rel-1',
          status: 'pending',
          environment: 'staging',
          network: 'rinkeby',
          metadata: {
            approvalStatus: 'pending',
          },
          createdAt: new Date('2018-10-24T09:00:00-05:00'),
          updatedAt: new Date('2018-10-24T09:05:00-05:00'),
        },
        {
          id: 'dep-2',
          releaseId: 'rel-1',
          status: 'ready',
          environment: 'staging',
          network: 'kovan',
          metadata: {
            approvalStatus: 'approved',
          },
          createdAt: new Date('2018-10-24T09:10:00-05:00'),
          updatedAt: new Date('2018-10-24T09:12:00-05:00'),
        },
        {
          id: 'dep-3',
          releaseId: 'rel-2',
          status: 'failed',
          environment: 'production',
          network: 'mainnet',
          metadata: {
            failureCategory: 'rpc',
          },
          createdAt: new Date('2018-10-24T09:15:00-05:00'),
          updatedAt: new Date('2018-10-24T09:18:00-05:00'),
        },
        {
          id: 'dep-4',
          releaseId: 'rel-2',
          status: 'failed',
          environment: 'production',
          network: 'mainnet',
          metadata: {
            failureCategory: 'approval',
          },
          createdAt: new Date('2018-10-24T09:20:00-05:00'),
          updatedAt: new Date('2018-10-24T09:30:00-05:00'),
        },
      ] as any),
    ).toEqual({
      totalReleases: 2,
      releasesWithFailures: 1,
      releasesAwaitingApproval: 1,
      releasesActiveOnMultipleNetworks: 1,
      releases: [
        {
          releaseId: 'rel-1',
          deploymentCount: 2,
          activeDeployments: 2,
          failedDeployments: 0,
          awaitingApproval: 1,
          failureCategories: [],
          networks: ['kovan', 'rinkeby'],
          environments: ['staging'],
          mostRecentUpdateAt: new Date('2018-10-24T09:12:00-05:00'),
        },
        {
          releaseId: 'rel-2',
          deploymentCount: 2,
          activeDeployments: 0,
          failedDeployments: 2,
          awaitingApproval: 0,
          failureCategories: ['approval', 'rpc'],
          networks: ['mainnet'],
          environments: ['production'],
          mostRecentUpdateAt: new Date('2018-10-24T09:30:00-05:00'),
        },
      ],
    });
  });

  it('keeps duplicated failure categories unique per release', () => {
    expect(
      buildReleaseActivitySummary([
        {
          id: 'dep-10',
          releaseId: 'rel-10',
          status: 'failed',
          environment: 'production',
          network: 'mainnet',
          metadata: {
            failureCategory: 'rpc',
          },
          createdAt: new Date('2018-10-24T10:00:00-05:00'),
          updatedAt: new Date('2018-10-24T10:01:00-05:00'),
        },
        {
          id: 'dep-11',
          releaseId: 'rel-10',
          status: 'failed',
          environment: 'production',
          network: 'mainnet',
          metadata: {
            failureCategory: 'rpc',
          },
          createdAt: new Date('2018-10-24T10:05:00-05:00'),
          updatedAt: new Date('2018-10-24T10:07:00-05:00'),
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        totalReleases: 1,
        releases: [
          expect.objectContaining({
            failureCategories: ['rpc'],
            networks: ['mainnet'],
            environments: ['production'],
          }),
        ],
      }),
    );
  });

  it('returns an empty summary when there are no deployments', () => {
    expect(buildReleaseActivitySummary([] as any)).toEqual({
      totalReleases: 0,
      releasesWithFailures: 0,
      releasesAwaitingApproval: 0,
      releasesActiveOnMultipleNetworks: 0,
      releases: [],
    });
  });

  it('tracks the latest timestamp even when createdAt is the only time available', () => {
    expect(
      buildReleaseActivitySummary([
        {
          id: 'dep-20',
          releaseId: 'rel-20',
          status: 'ready',
          environment: 'staging',
          network: 'rinkeby',
          metadata: {},
          createdAt: new Date('2018-10-24T11:00:00-05:00'),
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        releases: [
          expect.objectContaining({
            mostRecentUpdateAt: new Date('2018-10-24T11:00:00-05:00'),
          }),
        ],
      }),
    );
  });

  it('counts releases that span multiple environments without requiring multiple failures', () => {
    expect(
      buildReleaseActivitySummary([
        {
          id: 'dep-30',
          releaseId: 'rel-30',
          status: 'ready',
          environment: 'staging',
          network: 'rinkeby',
          metadata: {},
          createdAt: new Date('2018-10-24T11:10:00-05:00'),
        },
        {
          id: 'dep-31',
          releaseId: 'rel-30',
          status: 'ready',
          environment: 'production',
          network: 'mainnet',
          metadata: {},
          createdAt: new Date('2018-10-24T11:20:00-05:00'),
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        totalReleases: 1,
        releasesActiveOnMultipleNetworks: 1,
        releases: [
          expect.objectContaining({
            environments: ['production', 'staging'],
            networks: ['mainnet', 'rinkeby'],
          }),
        ],
      }),
    );
  });
});
