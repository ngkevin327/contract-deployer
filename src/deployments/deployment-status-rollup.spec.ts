import { buildDeploymentStatusRollup } from './deployment-status-rollup';

describe('buildDeploymentStatusRollup', () => {
  it('counts active, failed, and pending-approval deployments', () => {
    expect(
      buildDeploymentStatusRollup([
        {
          id: 'dep-1',
          status: 'pending',
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          id: 'dep-2',
          status: 'ready',
          metadata: {
            approvalStatus: 'approved',
          },
        },
        {
          id: 'dep-3',
          status: 'failed',
          metadata: {
            approvalStatus: 'approved',
            failureCategory: 'rpc',
            retryableFailure: true,
          },
        },
        {
          id: 'dep-4',
          status: 'failed',
          metadata: {
            approvalStatus: 'expired',
            failureCategory: 'approval',
            retryableFailure: false,
          },
        },
      ] as any),
    ).toEqual({
      total: 4,
      active: 2,
      failed: 2,
      awaitingApproval: 1,
      withRetryableFailures: 1,
      statuses: [
        {
          status: 'failed',
          count: 2,
        },
        {
          status: 'pending',
          count: 1,
        },
        {
          status: 'ready',
          count: 1,
        },
      ],
      failureCategories: [
        {
          category: 'approval',
          count: 1,
        },
        {
          category: 'rpc',
          count: 1,
        },
      ],
    });
  });

  it('keeps empty failure categories out of the rollup', () => {
    expect(
      buildDeploymentStatusRollup([
        {
          id: 'dep-10',
          status: 'succeeded',
          metadata: {
            approvalStatus: 'approved',
          },
        },
        {
          id: 'dep-11',
          status: 'broadcasting',
          metadata: null,
        },
      ] as any),
    ).toEqual({
      total: 2,
      active: 1,
      failed: 0,
      awaitingApproval: 0,
      withRetryableFailures: 0,
      statuses: [
        {
          status: 'broadcasting',
          count: 1,
        },
        {
          status: 'succeeded',
          count: 1,
        },
      ],
      failureCategories: [],
    });
  });

  it('counts rolling back deployments as active work', () => {
    expect(
      buildDeploymentStatusRollup([
        {
          id: 'dep-12',
          status: 'rolling_back',
          metadata: {
            approvalStatus: 'approved',
            failureCategory: 'rpc',
          },
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        total: 1,
        active: 1,
        failed: 0,
        failureCategories: [
          {
            category: 'rpc',
            count: 1,
          },
        ],
      }),
    );
  });
});
