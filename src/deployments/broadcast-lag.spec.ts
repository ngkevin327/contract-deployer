import { summarizeBroadcastLag } from './broadcast-lag';

describe('broadcast lag', () => {
  it('prefers the newest activity timestamp across heartbeat and snapshot state', () => {
    expect(
      summarizeBroadcastLag(
        1537453200000,
        {
          readyAt: 1537453100000,
          broadcastedAt: 1537453300000,
        },
        1537453315000,
      ),
    ).toEqual({
      mostRecentActivityAt: 1537453300000,
      activityLagMs: 15000,
      activitySource: 'snapshot',
      lagBucket: 'fresh',
    });
  });

  it('marks mid-range lag as delayed', () => {
    expect(
      summarizeBroadcastLag(
        1537453200000,
        {
          lastHeartbeatAt: 1537453200000,
        },
        1537453265000,
      ),
    ).toEqual({
      mostRecentActivityAt: 1537453200000,
      activityLagMs: 65000,
      activitySource: 'heartbeat',
      lagBucket: 'delayed',
    });
  });

  it('marks deployments without recent activity as stalled', () => {
    expect(
      summarizeBroadcastLag(
        null,
        {
          readyAt: 1537453000000,
        },
        1537453195000,
      ),
    ).toEqual({
      mostRecentActivityAt: 1537453000000,
      activityLagMs: 195000,
      activitySource: 'snapshot',
      lagBucket: 'stalled',
    });
  });
});
