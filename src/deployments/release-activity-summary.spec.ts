import { buildReleaseActivitySummary } from './release-activity-summary';

describe('buildReleaseActivitySummary', () => {
  it('summarizes deployment activity by release id', () => {
    expect(
      buildReleaseActivitySummary([
        {
          id: 'dep-1',
          releaseId: 'rel-1',
          status: 'pending',
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          id: 'dep-2',
          releaseId: 'rel-1',
          status: 'ready',
          metadata: {
            approvalStatus: 'approved',
          },
        },
        {
          id: 'dep-3',
          releaseId: 'rel-2',
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
          },
        },
        {
          id: 'dep-4',
          releaseId: 'rel-2',
          status: 'failed',
          metadata: {
            failureCategory: 'approval',
          },
        },
      ] as any),
    ).toEqual({
      totalReleases: 2,
      releasesWithFailures: 1,
      releasesAwaitingApproval: 1,
      releases: [
        {
          releaseId: 'rel-1',
          deploymentCount: 2,
          activeDeployments: 2,
          failedDeployments: 0,
          awaitingApproval: 1,
          failureCategories: [],
        },
        {
          releaseId: 'rel-2',
          deploymentCount: 2,
          activeDeployments: 0,
          failedDeployments: 2,
          awaitingApproval: 0,
          failureCategories: ['approval', 'rpc'],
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
          metadata: {
            failureCategory: 'rpc',
          },
        },
        {
          id: 'dep-11',
          releaseId: 'rel-10',
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
          },
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        totalReleases: 1,
        releases: [
          expect.objectContaining({
            failureCategories: ['rpc'],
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
      releases: [],
    });
  });
});
