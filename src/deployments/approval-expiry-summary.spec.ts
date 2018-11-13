import { buildApprovalExpirySummary } from './approval-expiry-summary';

describe('buildApprovalExpirySummary', () => {
  const now = new Date('2018-11-13T15:00:00.000Z');

  it('summarizes pending and expired approval windows by environment', () => {
    expect(
      buildApprovalExpirySummary(
        [
          {
            id: 'dep-1',
            environment: 'production',
            status: 'pending',
            approvalRequestedAt: new Date('2018-11-13T13:45:00.000Z'),
            approvalExpiresAt: new Date('2018-11-13T15:20:00.000Z'),
            approvedAt: null,
            metadata: {
              approvalStatus: 'pending',
            },
          },
          {
            id: 'dep-2',
            environment: 'production',
            status: 'pending',
            approvalRequestedAt: new Date('2018-11-13T13:00:00.000Z'),
            approvalExpiresAt: new Date('2018-11-13T14:30:00.000Z'),
            approvedAt: null,
            metadata: {
              approvalStatus: 'expired',
            },
          },
          {
            id: 'dep-3',
            environment: 'staging',
            status: 'ready',
            approvalRequestedAt: new Date('2018-11-13T12:00:00.000Z'),
            approvalExpiresAt: new Date('2018-11-13T14:00:00.000Z'),
            approvedAt: new Date('2018-11-13T13:40:00.000Z'),
            metadata: {
              approvalStatus: 'approved',
            },
          },
          {
            id: 'dep-4',
            environment: 'production',
            status: 'ready',
            approvalRequestedAt: new Date('2018-11-13T12:00:00.000Z'),
            approvalExpiresAt: new Date('2018-11-13T14:00:00.000Z'),
            approvedAt: new Date('2018-11-13T14:10:00.000Z'),
            metadata: {
              approvalStatus: 'approved',
            },
          },
        ] as any,
        now,
      ),
    ).toEqual({
      totalTrackedDeployments: 4,
      pendingApprovals: 2,
      expiredApprovals: 1,
      expiringWithinThirtyMinutes: 1,
      approvedAfterExpiry: 1,
      missingExpiryWindows: 0,
      byEnvironment: [
        {
          environment: 'production',
          pendingApprovals: 2,
          expiredApprovals: 1,
          expiringSoon: 1,
          approvedAfterExpiry: 1,
        },
        {
          environment: 'staging',
          pendingApprovals: 0,
          expiredApprovals: 0,
          expiringSoon: 0,
          approvedAfterExpiry: 0,
        },
      ],
      windows: [
        {
          window: 'approved',
          deploymentCount: 1,
          statuses: ['ready'],
        },
        {
          window: 'approved-late',
          deploymentCount: 1,
          statuses: ['ready'],
        },
        {
          window: 'expired',
          deploymentCount: 1,
          statuses: ['pending'],
        },
        {
          window: 'expiring-soon',
          deploymentCount: 1,
          statuses: ['pending'],
        },
      ],
    });
  });

  it('tracks deployments with missing expiry windows separately', () => {
    expect(
      buildApprovalExpirySummary(
        [
          {
            id: 'dep-10',
            environment: 'sandbox',
            status: 'pending',
            approvalRequestedAt: new Date('2018-11-13T14:00:00.000Z'),
            approvalExpiresAt: null,
            approvedAt: null,
            metadata: {
              approvalStatus: 'pending',
            },
          },
        ] as any,
        now,
      ),
    ).toEqual({
      totalTrackedDeployments: 1,
      pendingApprovals: 1,
      expiredApprovals: 0,
      expiringWithinThirtyMinutes: 0,
      approvedAfterExpiry: 0,
      missingExpiryWindows: 1,
      byEnvironment: [
        {
          environment: 'sandbox',
          pendingApprovals: 1,
          expiredApprovals: 0,
          expiringSoon: 0,
          approvedAfterExpiry: 0,
        },
      ],
      windows: [
        {
          window: 'missing-expiry',
          deploymentCount: 1,
          statuses: ['pending'],
        },
      ],
    });
  });

  it('ignores deployments that never entered an approval workflow', () => {
    expect(
      buildApprovalExpirySummary(
        [
          {
            id: 'dep-20',
            environment: 'development',
            status: 'ready',
            approvalRequestedAt: null,
            approvalExpiresAt: null,
            approvedAt: null,
            metadata: {
              approvalStatus: 'not-required',
            },
          },
        ] as any,
        now,
      ),
    ).toEqual({
      totalTrackedDeployments: 0,
      pendingApprovals: 0,
      expiredApprovals: 0,
      expiringWithinThirtyMinutes: 0,
      approvedAfterExpiry: 0,
      missingExpiryWindows: 0,
      byEnvironment: [],
      windows: [],
    });
  });
});
