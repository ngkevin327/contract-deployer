import { buildReleaseReadinessSummary } from './release-readiness-summary';

describe('buildReleaseReadinessSummary', () => {
  it('summarizes release readiness and approval blockers', () => {
    expect(
      buildReleaseReadinessSummary([
        {
          releaseId: 'rel-1',
          status: 'ready',
          environment: 'production',
          metadata: {
            approvalStatus: 'approved',
          },
        },
        {
          releaseId: 'rel-2',
          status: 'pending',
          environment: 'staging',
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          releaseId: 'rel-3',
          status: 'failed',
          environment: 'production',
          metadata: {
            approvalStatus: 'approved',
          },
        },
      ] as any),
    ).toEqual({
      trackedReleases: 3,
      readyReleases: 1,
      blockedReleases: 1,
      releasesAwaitingApproval: 1,
      productionBlockedReleases: 1,
      byRelease: [
        {
          releaseId: 'rel-1',
          deploymentCount: 1,
          readyDeployments: 1,
          failedDeployments: 0,
          pendingApprovals: 0,
          environments: ['production'],
          attentionLevel: 'ready',
        },
        {
          releaseId: 'rel-2',
          deploymentCount: 1,
          readyDeployments: 0,
          failedDeployments: 0,
          pendingApprovals: 1,
          environments: ['staging'],
          attentionLevel: 'waiting-approval',
        },
        {
          releaseId: 'rel-3',
          deploymentCount: 1,
          readyDeployments: 0,
          failedDeployments: 1,
          pendingApprovals: 0,
          environments: ['production'],
          attentionLevel: 'blocked',
        },
      ],
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          blockedReleases: 1,
          releasesAwaitingApproval: 0,
        },
        {
          environment: 'staging',
          deploymentCount: 1,
          blockedReleases: 0,
          releasesAwaitingApproval: 1,
        },
      ],
      buckets: [
        {
          bucket: 'blocked',
          deploymentCount: 1,
          releases: ['rel-3'],
        },
        {
          bucket: 'ready',
          deploymentCount: 1,
          releases: ['rel-1'],
        },
        {
          bucket: 'waiting-approval',
          deploymentCount: 1,
          releases: ['rel-2'],
        },
      ],
    });
  });

  it('keeps release summaries in watch when no deployment is ready yet', () => {
    expect(
      buildReleaseReadinessSummary([
        {
          releaseId: 'rel-10',
          status: 'pending',
          environment: 'development',
          metadata: {
            approvalStatus: 'not-required',
          },
        },
      ] as any),
    ).toEqual({
      trackedReleases: 1,
      readyReleases: 0,
      blockedReleases: 0,
      releasesAwaitingApproval: 0,
      productionBlockedReleases: 0,
      byRelease: [
        {
          releaseId: 'rel-10',
          deploymentCount: 1,
          readyDeployments: 0,
          failedDeployments: 0,
          pendingApprovals: 0,
          environments: ['development'],
          attentionLevel: 'watch',
        },
      ],
      byEnvironment: [
        {
          environment: 'development',
          deploymentCount: 1,
          blockedReleases: 0,
          releasesAwaitingApproval: 0,
        },
      ],
      buckets: [
        {
          bucket: 'watch',
          deploymentCount: 1,
          releases: ['rel-10'],
        },
      ],
    });
  });
});
