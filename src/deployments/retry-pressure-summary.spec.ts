import { buildRetryPressureSummary } from './retry-pressure-summary';

describe('buildRetryPressureSummary', () => {
  it('summarizes retry pressure across failed deployments', () => {
    expect(
      buildRetryPressureSummary([
        {
          id: 'dep-1',
          status: 'failed',
          attemptCount: 1,
          metadata: {
            failureCategory: 'rpc',
            retryableFailure: true,
          },
        },
        {
          id: 'dep-2',
          status: 'failed',
          attemptCount: 3,
          metadata: {
            failureCategory: 'rpc',
            retryableFailure: true,
          },
        },
        {
          id: 'dep-3',
          status: 'failed',
          attemptCount: 4,
          metadata: {
            failureCategory: 'approval',
            retryableFailure: false,
          },
        },
        {
          id: 'dep-4',
          status: 'pending',
          attemptCount: 3,
          metadata: {
            retryAttempt: 3,
          },
        },
        {
          id: 'dep-5',
          status: 'ready',
          attemptCount: 0,
          metadata: {},
        },
      ] as any),
    ).toEqual({
      totalFailedDeployments: 3,
      retryableFailures: 2,
      exhaustedFailures: 1,
      activeRetries: 1,
      averageAttempts: 2.7,
      byFailureCategory: [
        {
          failureCategory: 'approval',
          deploymentCount: 1,
          retryableFailures: 0,
          exhaustedFailures: 1,
          averageAttempts: 4,
        },
        {
          failureCategory: 'rpc',
          deploymentCount: 2,
          retryableFailures: 2,
          exhaustedFailures: 0,
          averageAttempts: 2,
        },
      ],
      attemptBuckets: [
        {
          bucket: 'aging',
          deploymentCount: 1,
          retryableFailures: 1,
          activeRetries: 1,
        },
        {
          bucket: 'early',
          deploymentCount: 1,
          retryableFailures: 1,
          activeRetries: 0,
        },
        {
          bucket: 'exhausted',
          deploymentCount: 1,
          retryableFailures: 0,
          activeRetries: 0,
        },
      ],
    });
  });

  it('defaults failures without metadata into an unknown bucket', () => {
    expect(
      buildRetryPressureSummary([
        {
          id: 'dep-10',
          status: 'failed',
          attemptCount: 0,
          metadata: null,
        },
      ] as any),
    ).toEqual({
      totalFailedDeployments: 1,
      retryableFailures: 0,
      exhaustedFailures: 0,
      activeRetries: 0,
      averageAttempts: 0,
      byFailureCategory: [
        {
          failureCategory: 'unknown',
          deploymentCount: 1,
          retryableFailures: 0,
          exhaustedFailures: 0,
          averageAttempts: 0,
        },
      ],
      attemptBuckets: [
        {
          bucket: 'early',
          deploymentCount: 1,
          retryableFailures: 0,
          activeRetries: 0,
        },
      ],
    });
  });

  it('does not count failed rows as active retries without an in-flight retry attempt', () => {
    expect(
      buildRetryPressureSummary([
        {
          id: 'dep-20',
          status: 'failed',
          attemptCount: 2,
          metadata: {
            failureCategory: 'rpc',
            retryableFailure: true,
          },
        },
        {
          id: 'dep-21',
          status: 'broadcasting',
          attemptCount: 2,
          metadata: {
            retryAttempt: 2,
          },
        },
      ] as any),
    ).toEqual({
      totalFailedDeployments: 1,
      retryableFailures: 1,
      exhaustedFailures: 0,
      activeRetries: 1,
      averageAttempts: 2,
      byFailureCategory: [
        {
          failureCategory: 'rpc',
          deploymentCount: 1,
          retryableFailures: 1,
          exhaustedFailures: 0,
          averageAttempts: 2,
        },
      ],
      attemptBuckets: [
        {
          bucket: 'aging',
          deploymentCount: 1,
          retryableFailures: 1,
          activeRetries: 1,
        },
      ],
    });
  });

  it('returns empty aggregates when no failed deployments are present', () => {
    expect(
      buildRetryPressureSummary([
        {
          id: 'dep-20',
          status: 'succeeded',
          attemptCount: 1,
          metadata: {
            retryableFailure: false,
          },
        },
      ] as any),
    ).toEqual({
      totalFailedDeployments: 0,
      retryableFailures: 0,
      exhaustedFailures: 0,
      activeRetries: 0,
      averageAttempts: 0,
      byFailureCategory: [],
      attemptBuckets: [],
    });
  });
});
