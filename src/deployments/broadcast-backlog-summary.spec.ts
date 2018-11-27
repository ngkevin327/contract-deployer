import { buildBroadcastBacklogSummary } from './broadcast-backlog-summary';

describe('buildBroadcastBacklogSummary', () => {
  const now = new Date('2018-11-14T17:00:00.000Z');

  it('summarizes queued deployments and stale ready backlog', () => {
    expect(
      buildBroadcastBacklogSummary(
        [
          {
            id: 'dep-1',
            environment: 'production',
            status: 'ready',
            lastTransitionAt: new Date('2018-11-14T16:55:00.000Z'),
            metadata: {
              phase: 'broadcasted',
            },
          },
          {
            id: 'dep-2',
            environment: 'production',
            status: 'ready',
            lastTransitionAt: new Date('2018-11-14T16:20:00.000Z'),
            metadata: {},
          },
          {
            id: 'dep-3',
            environment: 'staging',
            status: 'pending',
            lastTransitionAt: new Date('2018-11-14T16:30:00.000Z'),
            metadata: {
              approvalStatus: 'approved',
            },
          },
        {
          id: 'dep-4',
          environment: 'staging',
          status: 'broadcasting',
          lastTransitionAt: new Date('2018-11-14T16:58:00.000Z'),
          metadata: {},
        },
        {
          id: 'dep-5',
          environment: 'staging',
          status: 'pending',
          lastTransitionAt: new Date('2018-11-14T16:10:00.000Z'),
          metadata: {
            approvalStatus: 'expired',
          },
        },
      ] as any,
      now,
    ),
    ).toEqual({
      queuedDeployments: 3,
      blockedApprovals: 1,
      expiredApprovals: 1,
      staleReadyDeployments: 1,
      inflightBroadcasts: 1,
      byEnvironment: [
        {
          environment: 'production',
          queuedDeployments: 2,
          blockedApprovals: 0,
          expiredApprovals: 0,
          staleReadyDeployments: 1,
          oldestReadyMinutes: 40,
        },
        {
          environment: 'staging',
          queuedDeployments: 1,
          blockedApprovals: 1,
          expiredApprovals: 1,
          staleReadyDeployments: 1,
          oldestReadyMinutes: 30,
        },
      ],
      buckets: [
        {
          bucket: 'awaiting-worker-claim',
          deploymentCount: 1,
          statuses: ['pending'],
        },
        {
          bucket: 'expired-approval',
          deploymentCount: 1,
          statuses: ['pending'],
        },
        {
          bucket: 'fresh',
          deploymentCount: 1,
          statuses: ['ready'],
        },
        {
          bucket: 'inflight',
          deploymentCount: 1,
          statuses: ['broadcasting'],
        },
        {
          bucket: 'stale',
          deploymentCount: 1,
          statuses: ['ready'],
        },
      ],
    });
  });

  it('marks phase drift when ready rows already look like confirmation work', () => {
    expect(
      buildBroadcastBacklogSummary(
        [
          {
            id: 'dep-10',
            environment: 'production',
            status: 'ready',
            lastTransitionAt: new Date('2018-11-14T16:57:00.000Z'),
            metadata: {
              phase: 'confirming',
            },
          },
        ] as any,
        now,
      ),
    ).toEqual({
      queuedDeployments: 1,
      blockedApprovals: 0,
      expiredApprovals: 0,
      staleReadyDeployments: 0,
      inflightBroadcasts: 0,
      byEnvironment: [
        {
          environment: 'production',
          queuedDeployments: 1,
          blockedApprovals: 0,
          expiredApprovals: 0,
          staleReadyDeployments: 0,
          oldestReadyMinutes: 3,
        },
      ],
      buckets: [
        {
          bucket: 'phase-drift',
          deploymentCount: 1,
          statuses: ['ready'],
        },
      ],
    });
  });

  it('tracks pending rows whose approval window already expired', () => {
    expect(
      buildBroadcastBacklogSummary(
        [
          {
            id: 'dep-20',
            environment: 'sandbox',
            status: 'pending',
            lastTransitionAt: new Date('2018-11-14T16:00:00.000Z'),
            metadata: {
              approvalStatus: 'expired',
            },
          },
        ] as any,
        now,
      ),
    ).toEqual({
      queuedDeployments: 0,
      blockedApprovals: 0,
      expiredApprovals: 1,
      staleReadyDeployments: 0,
      inflightBroadcasts: 0,
      byEnvironment: [
        {
          environment: 'sandbox',
          queuedDeployments: 0,
          blockedApprovals: 0,
          expiredApprovals: 1,
          staleReadyDeployments: 0,
          oldestReadyMinutes: 0,
        },
      ],
      buckets: [
        {
          bucket: 'expired-approval',
          deploymentCount: 1,
          statuses: ['pending'],
        },
      ],
    });
  });

  it('returns outside-backlog buckets for unrelated statuses', () => {
    expect(
      buildBroadcastBacklogSummary(
        [
          {
            id: 'dep-21',
            environment: 'sandbox',
            status: 'failed',
            lastTransitionAt: new Date('2018-11-14T16:00:00.000Z'),
            metadata: {
              approvalStatus: 'expired',
            },
          },
        ] as any,
        now,
      ),
    ).toEqual({
      queuedDeployments: 0,
      blockedApprovals: 0,
      expiredApprovals: 0,
      staleReadyDeployments: 0,
      inflightBroadcasts: 0,
      byEnvironment: [],
      buckets: [
        {
          bucket: 'outside-backlog',
          deploymentCount: 1,
          statuses: ['failed'],
        },
      ],
    });
  });
});
