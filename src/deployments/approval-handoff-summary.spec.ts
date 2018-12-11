import { buildApprovalHandoffSummary } from './approval-handoff-summary';

describe('buildApprovalHandoffSummary', () => {
  it('summarizes approval handoffs by approver', () => {
    expect(
      buildApprovalHandoffSummary([
        {
          id: 'dep-1',
          approvalRequestedAt: new Date('2018-12-03T14:00:00.000Z'),
          approvedAt: new Date('2018-12-03T14:05:00.000Z'),
          approvedBy: 'alex',
          approvalOverrideReason: null,
          metadata: {
            approvalStatus: 'approved',
          },
        },
        {
          id: 'dep-2',
          approvalRequestedAt: new Date('2018-12-03T14:03:00.000Z'),
          approvedAt: new Date('2018-12-03T14:17:00.000Z'),
          approvedBy: 'alex',
          approvalOverrideReason: 'release hotfix',
          metadata: {
            approvalStatus: 'approved',
          },
        },
        {
          id: 'dep-3',
          approvalRequestedAt: new Date('2018-12-03T14:10:00.000Z'),
          approvedAt: null,
          approvedBy: null,
          approvalOverrideReason: null,
          metadata: {
            approvalStatus: 'pending',
          },
        },
      ] as any),
    ).toEqual({
      pendingApprovals: 1,
      approvedDeployments: 2,
      overrideApprovals: 1,
      averageApprovalMinutes: 9.5,
      unknownApprovalTimes: 0,
      attentionApprovers: 1,
      byApprover: [
        {
          approvedBy: 'alex',
          deploymentCount: 2,
          overrideApprovals: 1,
          averageApprovalMinutes: 9.5,
          attentionLevel: 'watch',
        },
      ],
      buckets: [
        {
          bucket: 'approved',
          deploymentCount: 1,
          approvalStatuses: ['approved'],
        },
        {
          bucket: 'approved-with-override',
          deploymentCount: 1,
          approvalStatuses: ['approved'],
        },
        {
          bucket: 'awaiting-approval',
          deploymentCount: 1,
          approvalStatuses: ['pending'],
        },
      ],
    });
  });

  it('tracks approved rows without usable timing metadata', () => {
    expect(
      buildApprovalHandoffSummary([
        {
          id: 'dep-10',
          approvalRequestedAt: null,
          approvedAt: new Date('2018-12-03T14:05:00.000Z'),
          approvedBy: 'casey',
          approvalOverrideReason: null,
          metadata: {
            approvalStatus: 'approved',
          },
        },
      ] as any),
    ).toEqual({
      pendingApprovals: 0,
      approvedDeployments: 1,
      overrideApprovals: 0,
      averageApprovalMinutes: 0,
      unknownApprovalTimes: 1,
      attentionApprovers: 0,
      byApprover: [
        {
          approvedBy: 'casey',
          deploymentCount: 1,
          overrideApprovals: 0,
          averageApprovalMinutes: 0,
          attentionLevel: 'steady',
        },
      ],
      buckets: [
        {
          bucket: 'approved',
          deploymentCount: 1,
          approvalStatuses: ['approved'],
        },
      ],
    });
  });

  it('keeps expired approvals separate from pending ones', () => {
    expect(
      buildApprovalHandoffSummary([
        {
          id: 'dep-20',
          approvalRequestedAt: new Date('2018-12-03T14:00:00.000Z'),
          approvedAt: null,
          approvedBy: null,
          approvalOverrideReason: null,
          metadata: {
            approvalStatus: 'expired',
          },
        },
      ] as any),
    ).toEqual({
      pendingApprovals: 0,
      approvedDeployments: 0,
      overrideApprovals: 0,
      averageApprovalMinutes: 0,
      unknownApprovalTimes: 0,
      attentionApprovers: 0,
      byApprover: [],
      buckets: [
        {
          bucket: 'expired',
          deploymentCount: 1,
          approvalStatuses: ['expired'],
        },
      ],
    });
  });

  it('marks approvers critical when overrides coincide with slow approvals', () => {
    expect(
      buildApprovalHandoffSummary([
        {
          id: 'dep-30',
          approvalRequestedAt: new Date('2018-12-03T14:00:00.000Z'),
          approvedAt: new Date('2018-12-03T14:15:00.000Z'),
          approvedBy: 'morgan',
          approvalOverrideReason: 'hotfix',
          metadata: {
            approvalStatus: 'approved',
          },
        },
      ] as any),
    ).toEqual({
      pendingApprovals: 0,
      approvedDeployments: 1,
      overrideApprovals: 1,
      averageApprovalMinutes: 15,
      unknownApprovalTimes: 0,
      attentionApprovers: 1,
      byApprover: [
        {
          approvedBy: 'morgan',
          deploymentCount: 1,
          overrideApprovals: 1,
          averageApprovalMinutes: 15,
          attentionLevel: 'critical',
        },
      ],
      buckets: [
        {
          bucket: 'approved-with-override',
          deploymentCount: 1,
          approvalStatuses: ['approved'],
        },
      ],
    });
  });
});
