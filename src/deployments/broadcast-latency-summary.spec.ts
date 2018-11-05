import { buildBroadcastLatencySummary } from './broadcast-latency-summary';

describe('buildBroadcastLatencySummary', () => {
  it('summarizes broadcast queue latency across deployments', () => {
    expect(
      buildBroadcastLatencySummary([
        {
          id: 'dep-1',
          environment: 'production',
          status: 'broadcasting',
          currentStep: 'submitted-to-network',
          lastTransitionAt: new Date('2018-11-05T10:00:00.000Z'),
          metadata: {
            broadcastedAt: '2018-11-05T10:03:00.000Z',
          },
        },
        {
          id: 'dep-2',
          environment: 'production',
          status: 'confirming',
          currentStep: 'submitted-to-network',
          lastTransitionAt: new Date('2018-11-05T09:30:00.000Z'),
          metadata: {
            broadcastedAt: '2018-11-05T10:00:00.000Z',
          },
        },
        {
          id: 'dep-3',
          environment: 'staging',
          status: 'ready',
          lastTransitionAt: new Date('2018-11-05T09:50:00.000Z'),
          metadata: {},
        },
      ] as any),
    ).toEqual({
      totalBroadcastedDeployments: 2,
      averageQueueMinutes: 16.5,
      fastBroadcasts: 1,
      slowBroadcasts: 1,
      currentlyQueued: 1,
      phaseMismatches: 1,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          fastBroadcasts: 1,
          averageQueueMinutes: 16.5,
          slowBroadcasts: 1,
          phaseMismatches: 1,
        },
      ],
      buckets: [
        {
          bucket: 'fast',
          deploymentCount: 1,
          statuses: ['broadcasting'],
        },
        {
          bucket: 'queued',
          deploymentCount: 1,
          statuses: ['ready'],
        },
        {
          bucket: 'stalled',
          deploymentCount: 1,
          statuses: ['confirming'],
        },
      ],
    });
  });

  it('treats missing timestamps as unknown latency buckets', () => {
    expect(
      buildBroadcastLatencySummary([
        {
          id: 'dep-10',
          environment: 'staging',
          status: 'broadcasting',
          lastTransitionAt: null,
          metadata: {
            broadcastedAt: '2018-11-05T10:00:00.000Z',
          },
        },
      ] as any),
    ).toEqual({
      totalBroadcastedDeployments: 1,
      averageQueueMinutes: 0,
      fastBroadcasts: 0,
      slowBroadcasts: 0,
      currentlyQueued: 0,
      phaseMismatches: 0,
      byEnvironment: [
        {
          environment: 'staging',
          deploymentCount: 1,
          fastBroadcasts: 0,
          averageQueueMinutes: 0,
          slowBroadcasts: 0,
          phaseMismatches: 0,
        },
      ],
      buckets: [
        {
          bucket: 'unknown',
          deploymentCount: 1,
          statuses: ['broadcasting'],
        },
      ],
    });
  });

  it('returns empty latency aggregates when nothing has been broadcasted', () => {
    expect(buildBroadcastLatencySummary([] as any)).toEqual({
      totalBroadcastedDeployments: 0,
      averageQueueMinutes: 0,
      fastBroadcasts: 0,
      slowBroadcasts: 0,
      currentlyQueued: 0,
      phaseMismatches: 0,
      byEnvironment: [],
      buckets: [],
    });
  });

  it('marks stalled buckets when status and phase diverge', () => {
    expect(
      buildBroadcastLatencySummary([
        {
          id: 'dep-20',
          environment: 'staging',
          status: 'broadcasting',
          currentStep: 'await-confirmation',
          lastTransitionAt: new Date('2018-11-05T09:00:00.000Z'),
          metadata: {
            broadcastedAt: '2018-11-05T09:05:00.000Z',
          },
        },
      ] as any),
    ).toEqual({
      totalBroadcastedDeployments: 1,
      averageQueueMinutes: 5,
      fastBroadcasts: 1,
      slowBroadcasts: 0,
      currentlyQueued: 0,
      phaseMismatches: 1,
      byEnvironment: [
        {
          environment: 'staging',
          deploymentCount: 1,
          fastBroadcasts: 1,
          averageQueueMinutes: 5,
          slowBroadcasts: 0,
          phaseMismatches: 1,
        },
      ],
      buckets: [
        {
          bucket: 'stalled',
          deploymentCount: 1,
          statuses: ['broadcasting'],
        },
      ],
    });
  });

  it('tracks fast broadcasts separately from slower queues', () => {
    expect(
      buildBroadcastLatencySummary([
        {
          id: 'dep-30',
          environment: 'production',
          status: 'confirming',
          currentStep: 'await-confirmation',
          lastTransitionAt: new Date('2018-11-05T09:00:00.000Z'),
          metadata: {
            broadcastedAt: '2018-11-05T09:04:00.000Z',
          },
        },
        {
          id: 'dep-31',
          environment: 'production',
          status: 'confirming',
          currentStep: 'await-confirmation',
          lastTransitionAt: new Date('2018-11-05T09:00:00.000Z'),
          metadata: {
            broadcastedAt: '2018-11-05T09:16:00.000Z',
          },
        },
      ] as any),
    ).toEqual({
      totalBroadcastedDeployments: 2,
      averageQueueMinutes: 10,
      fastBroadcasts: 1,
      slowBroadcasts: 0,
      currentlyQueued: 0,
      phaseMismatches: 0,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          fastBroadcasts: 1,
          averageQueueMinutes: 10,
          slowBroadcasts: 0,
          phaseMismatches: 0,
        },
      ],
      buckets: [
        {
          bucket: 'fast',
          deploymentCount: 1,
          statuses: ['confirming'],
        },
        {
          bucket: 'steady',
          deploymentCount: 1,
          statuses: ['confirming'],
        },
      ],
    });
  });
});
