import { buildRetryExhaustionSummary } from './retry-exhaustion-summary';

describe('buildRetryExhaustionSummary', () => {
  it('summarizes retry exhaustion by failure category', () => {
    expect(
      buildRetryExhaustionSummary([
        {
          id: 'dep-1',
          status: 'failed',
          attemptCount: 4,
          metadata: {
            retryableFailure: true,
            failureCategory: 'rpc',
          },
        },
        {
          id: 'dep-2',
          status: 'failed',
          attemptCount: 3,
          metadata: {
            retryableFailure: true,
            failureCategory: 'rpc',
          },
        },
        {
          id: 'dep-3',
          status: 'failed',
          attemptCount: 1,
          metadata: {
            retryableFailure: false,
            failureCategory: 'approval',
          },
        },
      ] as any),
    ).toEqual({
      failedDeployments: 3,
      retryableFailures: 2,
      exhaustedFailures: 1,
      nearLimitFailures: 1,
      policyBlockedFailures: 1,
      averageAttemptCount: 2.7,
      byFailureCategory: [
        {
          category: 'approval',
          deploymentCount: 1,
          exhaustedFailures: 0,
          nearLimitFailures: 0,
        },
        {
          category: 'rpc',
          deploymentCount: 2,
          exhaustedFailures: 1,
          nearLimitFailures: 1,
        },
      ],
      buckets: [
        {
          bucket: 'exhausted',
          deploymentCount: 1,
          statuses: ['failed'],
        },
        {
          bucket: 'policy-blocked',
          deploymentCount: 1,
          statuses: ['failed'],
        },
        {
          bucket: 'recoverable',
          deploymentCount: 1,
          statuses: ['failed'],
        },
      ],
    });
  });

  it('places active rows outside failed retry accounting', () => {
    expect(
      buildRetryExhaustionSummary([
        {
          id: 'dep-10',
          status: 'ready',
          attemptCount: 0,
          metadata: {},
        },
      ] as any),
    ).toEqual({
      failedDeployments: 0,
      retryableFailures: 0,
      exhaustedFailures: 0,
      nearLimitFailures: 0,
      policyBlockedFailures: 0,
      averageAttemptCount: 0,
      byFailureCategory: [],
      buckets: [
        {
          bucket: 'active',
          deploymentCount: 1,
          statuses: ['ready'],
        },
      ],
    });
  });

  it('treats near-limit failures separately from exhausted ones', () => {
    expect(
      buildRetryExhaustionSummary(
        [
          {
            id: 'dep-20',
            status: 'failed',
            attemptCount: 3,
            metadata: {
              retryableFailure: true,
              failureCategory: 'kms',
            },
          },
          {
            id: 'dep-21',
            status: 'failed',
            attemptCount: 4,
            metadata: {
              retryableFailure: true,
              failureCategory: 'kms',
            },
          },
        ] as any,
        4,
      ),
    ).toEqual({
      failedDeployments: 2,
      retryableFailures: 2,
      exhaustedFailures: 1,
      nearLimitFailures: 1,
      policyBlockedFailures: 0,
      averageAttemptCount: 3.5,
      byFailureCategory: [
        {
          category: 'kms',
          deploymentCount: 2,
          exhaustedFailures: 1,
          nearLimitFailures: 1,
        },
      ],
      buckets: [
        {
          bucket: 'exhausted',
          deploymentCount: 1,
          statuses: ['failed'],
        },
        {
          bucket: 'recoverable',
          deploymentCount: 1,
          statuses: ['failed'],
        },
      ],
    });
  });
});
