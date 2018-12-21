import { buildApprovalOverrideSummary } from './approval-override-summary';

describe('buildApprovalOverrideSummary', () => {
  it('summarizes override approvals by approver', () => {
    expect(
      buildApprovalOverrideSummary([
        {
          approvedBy: 'alex',
          environment: 'production',
          approvalOverrideReason: 'late signer rotation',
          metadata: {
            approvalStatus: 'approved',
            approvedWithOverride: true,
          },
        },
        {
          approvedBy: 'alex',
          environment: 'staging',
          metadata: {
            approvalStatus: 'approved',
            approvedWithOverride: false,
          },
        },
        {
          approvedBy: 'sam',
          environment: 'production',
          metadata: {
            approvalStatus: 'approved',
            approvedWithOverride: true,
          },
        },
      ] as any),
    ).toEqual({
      approvedDeployments: 3,
      overrideApprovals: 2,
      missingOverrideReasons: 1,
      productionOverrides: 2,
      byApprover: [
        {
          approvedBy: 'alex',
          deploymentCount: 2,
          overrideApprovals: 1,
          missingOverrideReasons: 0,
          environments: ['production', 'staging'],
          attentionLevel: 'watch',
        },
        {
          approvedBy: 'sam',
          deploymentCount: 1,
          overrideApprovals: 1,
          missingOverrideReasons: 1,
          environments: ['production'],
          attentionLevel: 'critical',
        },
      ],
      buckets: [
        {
          bucket: 'critical',
          deploymentCount: 1,
          approvers: ['sam'],
        },
        {
          bucket: 'watch',
          deploymentCount: 2,
          approvers: ['alex'],
        },
      ],
    });
  });

  it('ignores pending approvals when summarizing overrides', () => {
    expect(
      buildApprovalOverrideSummary([
        {
          approvedBy: null,
          environment: 'production',
          metadata: {
            approvalStatus: 'pending',
            approvedWithOverride: false,
          },
        },
      ] as any),
    ).toEqual({
      approvedDeployments: 0,
      overrideApprovals: 0,
      missingOverrideReasons: 0,
      productionOverrides: 0,
      byApprover: [],
      buckets: [],
    });
  });
});
