import { buildDeploymentApprovalOverview } from './deployment-approval-overview';

describe('buildDeploymentApprovalOverview', () => {
  it('counts manual approval load across environments', () => {
    expect(
      buildDeploymentApprovalOverview([
        {
          id: 'dep-1',
          status: 'pending',
          environment: 'production',
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          id: 'dep-2',
          status: 'pending',
          environment: 'staging',
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          id: 'dep-3',
          status: 'failed',
          environment: 'production',
          metadata: {
            approvalStatus: 'expired',
          },
        },
        {
          id: 'dep-4',
          status: 'ready',
          environment: 'production',
          metadata: {
            approvalStatus: 'approved',
            approvedWithOverride: true,
          },
        },
        {
          id: 'dep-5',
          status: 'pending',
          environment: 'development',
          metadata: {
            approvalStatus: 'not-required',
          },
        },
      ] as any),
    ).toEqual({
      totalManualApprovals: 4,
      pendingApprovals: 2,
      expiredApprovals: 1,
      approvedWithOverride: 1,
      productionPending: 1,
      byEnvironment: [
        {
          environment: 'production',
          total: 3,
          pending: 1,
          expired: 1,
        },
        {
          environment: 'staging',
          total: 1,
          pending: 1,
          expired: 0,
        },
      ],
    });
  });

  it('ignores unknown or not-required approval states', () => {
    expect(
      buildDeploymentApprovalOverview([
        {
          id: 'dep-10',
          status: 'pending',
          environment: 'development',
          metadata: null,
        },
        {
          id: 'dep-11',
          status: 'pending',
          environment: 'development',
          metadata: {
            approvalStatus: 'not-required',
          },
        },
      ] as any),
    ).toEqual({
      totalManualApprovals: 0,
      pendingApprovals: 0,
      expiredApprovals: 0,
      approvedWithOverride: 0,
      productionPending: 0,
      byEnvironment: [],
    });
  });

  it('counts only pending rows toward the approval backlog', () => {
    expect(
      buildDeploymentApprovalOverview([
        {
          id: 'dep-20',
          status: 'ready',
          environment: 'production',
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          id: 'dep-21',
          status: 'pending',
          environment: 'production',
          metadata: {
            approvalStatus: 'pending',
          },
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        totalManualApprovals: 2,
        pendingApprovals: 1,
        productionPending: 1,
      }),
    );
  });
});
