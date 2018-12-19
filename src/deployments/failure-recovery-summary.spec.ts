import { buildFailureRecoverySummary } from './failure-recovery-summary';

describe('buildFailureRecoverySummary', () => {
  it('summarizes recovery posture by failure category', () => {
    expect(
      buildFailureRecoverySummary([
        {
          id: 'dep-1',
          status: 'failed',
          attemptCount: 2,
          metadata: {
            failureCategory: 'rpc',
            retryableFailure: true,
            recoveredFromFailure: true,
          },
        },
        {
          id: 'dep-2',
          status: 'failed',
          attemptCount: 4,
          metadata: {
            failureCategory: 'rpc',
            retryableFailure: true,
          },
        },
        {
          id: 'dep-3',
          status: 'failed',
          attemptCount: 1,
          metadata: {
            failureCategory: 'approval',
            retryableFailure: false,
          },
        },
      ] as any),
    ).toEqual({
      failedDeployments: 3,
      retryableFailures: 2,
      recoveredDeployments: 1,
      pendingRecoveryDeployments: 0,
      exhaustedRecoveries: 1,
      blockedFailures: 1,
      byFailureCategory: [
        {
          category: 'approval',
          deploymentCount: 1,
          recoveredDeployments: 0,
          retryableFailures: 0,
          exhaustedRecoveries: 0,
          blockedFailures: 1,
        },
        {
          category: 'rpc',
          deploymentCount: 2,
          recoveredDeployments: 1,
          retryableFailures: 2,
          exhaustedRecoveries: 1,
          blockedFailures: 0,
        },
      ],
      buckets: [
        {
          bucket: 'blocked',
          deploymentCount: 1,
          categories: ['approval'],
        },
        {
          bucket: 'exhausted',
          deploymentCount: 1,
          categories: ['rpc'],
        },
        {
          bucket: 'recovered',
          deploymentCount: 1,
          categories: ['rpc'],
        },
      ],
    });
  });

  it('tracks retryable failures that have not exhausted recovery yet', () => {
    expect(
      buildFailureRecoverySummary([
        {
          id: 'dep-10',
          status: 'failed',
          attemptCount: 2,
          metadata: {
            failureCategory: 'kms',
            retryableFailure: true,
          },
        },
      ] as any),
    ).toEqual({
      failedDeployments: 1,
      retryableFailures: 1,
      recoveredDeployments: 0,
      pendingRecoveryDeployments: 1,
      exhaustedRecoveries: 0,
      blockedFailures: 0,
      byFailureCategory: [
        {
          category: 'kms',
          deploymentCount: 1,
          recoveredDeployments: 0,
          retryableFailures: 1,
          exhaustedRecoveries: 0,
          blockedFailures: 0,
        },
      ],
      buckets: [
        {
          bucket: 'pending-recovery',
          deploymentCount: 1,
          categories: ['kms'],
        },
      ],
    });
  });
});
