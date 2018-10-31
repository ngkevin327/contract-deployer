import { buildApprovalWaitSummary } from './approval-wait-summary';

describe('buildApprovalWaitSummary', () => {
  it('summarizes pending, approved, and expired approval waits', () => {
    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-10-30T12:00:00-05:00').getTime());

    expect(
      buildApprovalWaitSummary([
        {
          id: 'dep-1',
          releaseId: 'rel-1',
          environment: 'production',
          approvalRequestedAt: new Date('2018-10-30T11:48:00-05:00'),
          approvedAt: null,
          approvalExpiresAt: new Date('2018-10-30T12:15:00-05:00'),
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          id: 'dep-2',
          releaseId: 'rel-2',
          environment: 'staging',
          approvalRequestedAt: new Date('2018-10-30T11:10:00-05:00'),
          approvedAt: new Date('2018-10-30T11:32:00-05:00'),
          approvalExpiresAt: new Date('2018-10-30T11:55:00-05:00'),
          metadata: {
            approvalStatus: 'approved',
          },
        },
        {
          id: 'dep-3',
          releaseId: 'rel-3',
          environment: 'production',
          approvalRequestedAt: new Date('2018-10-30T10:25:00-05:00'),
          approvedAt: null,
          approvalExpiresAt: new Date('2018-10-30T10:45:00-05:00'),
          metadata: {
            approvalStatus: 'expired',
          },
        },
      ] as any),
    ).toEqual({
      totalRequests: 3,
      pendingRequests: 1,
      approvedRequests: 1,
      expiredRequests: 1,
      overdueRequests: 0,
      requestsWithOverride: 0,
      averageWaitMinutes: 18,
      longestPendingWaitMinutes: 12,
      byEnvironment: [
        {
          environment: 'production',
          requestCount: 2,
          pendingRequests: 1,
          averageWaitMinutes: 16,
          overdueRequests: 0,
        },
        {
          environment: 'staging',
          requestCount: 1,
          pendingRequests: 0,
          averageWaitMinutes: 22,
          overdueRequests: 0,
        },
      ],
      buckets: [
        {
          bucket: 'approved-aging',
          requestCount: 1,
          releaseIds: ['rel-2'],
          environments: ['staging'],
        },
        {
          bucket: 'expired',
          requestCount: 1,
          releaseIds: ['rel-3'],
          environments: ['production'],
        },
        {
          bucket: 'pending-fresh',
          requestCount: 1,
          releaseIds: ['rel-1'],
          environments: ['production'],
        },
      ],
    });

    Date.now = realDateNow;
  });

  it('tracks long running pending approvals separately from completed waits', () => {
    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-10-30T12:00:00-05:00').getTime());

    expect(
      buildApprovalWaitSummary([
        {
          id: 'dep-10',
          releaseId: 'rel-10',
          environment: 'staging',
          approvalRequestedAt: new Date('2018-10-30T11:05:00-05:00'),
          approvedAt: null,
          approvalExpiresAt: new Date('2018-10-30T12:20:00-05:00'),
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          id: 'dep-11',
          releaseId: 'rel-11',
          environment: 'staging',
          approvalRequestedAt: new Date('2018-10-30T11:40:00-05:00'),
          approvedAt: null,
          approvalExpiresAt: new Date('2018-10-30T12:10:00-05:00'),
          metadata: {
            approvalStatus: 'pending',
          },
        },
      ] as any),
    ).toEqual({
      totalRequests: 2,
      pendingRequests: 2,
      approvedRequests: 0,
      expiredRequests: 0,
      overdueRequests: 0,
      requestsWithOverride: 0,
      averageWaitMinutes: 38,
      longestPendingWaitMinutes: 55,
      byEnvironment: [
        {
          environment: 'staging',
          requestCount: 2,
          pendingRequests: 2,
          averageWaitMinutes: 38,
          overdueRequests: 0,
        },
      ],
      buckets: [
        {
          bucket: 'pending-aging',
          requestCount: 1,
          releaseIds: ['rel-11'],
          environments: ['staging'],
        },
        {
          bucket: 'pending-stale',
          requestCount: 1,
          releaseIds: ['rel-10'],
          environments: ['staging'],
        },
      ],
    });

    Date.now = realDateNow;
  });

  it('returns empty aggregates when no approval requests exist', () => {
    expect(buildApprovalWaitSummary([] as any)).toEqual({
      totalRequests: 0,
      pendingRequests: 0,
      approvedRequests: 0,
      expiredRequests: 0,
      overdueRequests: 0,
      requestsWithOverride: 0,
      averageWaitMinutes: 0,
      longestPendingWaitMinutes: 0,
      byEnvironment: [],
      buckets: [],
    });
  });

  it('marks overdue pending approvals and override approvals separately', () => {
    const realDateNow = Date.now;
    Date.now = jest.fn(() => new Date('2018-10-30T12:00:00-05:00').getTime());

    expect(
      buildApprovalWaitSummary([
        {
          id: 'dep-20',
          releaseId: 'rel-20',
          environment: 'production',
          approvalRequestedAt: new Date('2018-10-30T11:25:00-05:00'),
          approvedAt: null,
          approvalExpiresAt: new Date('2018-10-30T11:50:00-05:00'),
          approvalOverrideReason: null,
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          id: 'dep-21',
          releaseId: 'rel-21',
          environment: 'production',
          approvalRequestedAt: new Date('2018-10-30T10:55:00-05:00'),
          approvedAt: new Date('2018-10-30T11:05:00-05:00'),
          approvalExpiresAt: new Date('2018-10-30T11:35:00-05:00'),
          approvalOverrideReason: 'release manager approved after review channel outage',
          metadata: {
            approvalStatus: 'approved',
          },
        },
      ] as any),
    ).toEqual({
      totalRequests: 2,
      pendingRequests: 1,
      approvedRequests: 1,
      expiredRequests: 0,
      overdueRequests: 1,
      requestsWithOverride: 1,
      averageWaitMinutes: 23,
      longestPendingWaitMinutes: 35,
      byEnvironment: [
        {
          environment: 'production',
          requestCount: 2,
          pendingRequests: 1,
          averageWaitMinutes: 23,
          overdueRequests: 1,
        },
      ],
      buckets: [
        {
          bucket: 'approved-fast',
          requestCount: 1,
          releaseIds: ['rel-21'],
          environments: ['production'],
        },
        {
          bucket: 'pending-aging',
          requestCount: 1,
          releaseIds: ['rel-20'],
          environments: ['production'],
        },
      ],
    });

    Date.now = realDateNow;
  });
});
