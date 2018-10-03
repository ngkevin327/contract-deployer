import { toDeploymentRetryReview } from './deployment-retry-review';

describe('toDeploymentRetryReview', () => {
  it('carries failure guidance into retry reviews', () => {
    expect(
      toDeploymentRetryReview(
        {
          id: 'dep-401',
          status: 'failed',
          attemptCount: 1,
          metadata: {
            failureCategory: 'rpc',
            failureOperatorAction: 'inspect-rpc',
            retryableFailure: true,
          },
        } as any,
        4,
      ),
    ).toEqual({
      deploymentId: 'dep-401',
      status: 'failed',
      attemptCount: 1,
      maxAttempts: 4,
      retryAllowed: true,
      reason: 'retry budget remains',
      failureCategory: 'rpc',
      operatorAction: 'inspect-rpc',
      retryBlockedByPolicy: false,
    });
  });

  it('blocks retry review when policy marks the failure as non-retryable', () => {
    expect(
      toDeploymentRetryReview(
        {
          id: 'dep-402',
          status: 'failed',
          attemptCount: 1,
          metadata: {
            failureCategory: 'approval',
            failureOperatorAction: 'review-approval',
            retryableFailure: false,
          },
        } as any,
        4,
      ),
    ).toEqual({
      deploymentId: 'dep-402',
      status: 'failed',
      attemptCount: 1,
      maxAttempts: 4,
      retryAllowed: false,
      reason: 'retry blocked by failure policy',
      failureCategory: 'approval',
      operatorAction: 'review-approval',
      retryBlockedByPolicy: true,
    });
  });
});
