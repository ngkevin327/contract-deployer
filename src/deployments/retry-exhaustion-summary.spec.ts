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
          attemptCount: 2,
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
      averageAttemptCount: 2.3,
      byFailureCategory: [
        {
          category: 'approval',
          deploymentCount: 1,
          exhaustedFailures: 0,
        },
        {
          category: 'rpc',
          deploymentCount: 2,
          exhaustedFailures: 1,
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
});
