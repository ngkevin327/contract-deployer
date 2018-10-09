import { buildDeploymentFailureRollup } from './deployment-failure-rollup';

describe('buildDeploymentFailureRollup', () => {
  it('groups failed deployments by category, action, environment, and network', () => {
    expect(
      buildDeploymentFailureRollup([
        {
          id: 'dep-1',
          status: 'failed',
          environment: 'production',
          network: 'mainnet',
          metadata: {
            failureCategory: 'rpc',
            failureOperatorAction: 'inspect-rpc',
            retryableFailure: true,
          },
        },
        {
          id: 'dep-2',
          status: 'failed',
          environment: 'production',
          network: 'mainnet',
          metadata: {
            failureCategory: 'approval',
            failureOperatorAction: 'review-approval',
            retryableFailure: false,
          },
        },
        {
          id: 'dep-3',
          status: 'failed',
          environment: 'staging',
          network: 'rinkeby',
          metadata: {
            failureCategory: 'rpc',
            failureOperatorAction: 'inspect-rpc',
            retryableFailure: true,
          },
        },
        {
          id: 'dep-4',
          status: 'ready',
          environment: 'staging',
          network: 'rinkeby',
          metadata: {
            failureCategory: 'rpc',
            failureOperatorAction: 'inspect-rpc',
            retryableFailure: true,
          },
        },
      ] as any),
    ).toEqual({
      totalFailures: 3,
      retryableFailures: 2,
      byCategory: [
        {
          category: 'approval',
          count: 1,
        },
        {
          category: 'rpc',
          count: 2,
        },
      ],
      byOperatorAction: [
        {
          action: 'inspect-rpc',
          count: 2,
        },
        {
          action: 'review-approval',
          count: 1,
        },
      ],
      byEnvironment: [
        {
          environment: 'production',
          count: 2,
        },
        {
          environment: 'staging',
          count: 1,
        },
      ],
      byNetwork: [
        {
          network: 'mainnet',
          count: 2,
        },
        {
          network: 'rinkeby',
          count: 1,
        },
      ],
    });
  });

  it('ignores missing category and action metadata without failing the rollup', () => {
    expect(
      buildDeploymentFailureRollup([
        {
          id: 'dep-10',
          status: 'failed',
          environment: 'staging',
          network: 'rinkeby',
          metadata: {},
        },
        {
          id: 'dep-11',
          status: 'failed',
          environment: 'staging',
          network: 'rinkeby',
          metadata: null,
        },
      ] as any),
    ).toEqual({
      totalFailures: 2,
      retryableFailures: 0,
      byCategory: [],
      byOperatorAction: [],
      byEnvironment: [
        {
          environment: 'staging',
          count: 2,
        },
      ],
      byNetwork: [
        {
          network: 'rinkeby',
          count: 2,
        },
      ],
    });
  });

  it('returns empty buckets when there are no failed deployments', () => {
    expect(
      buildDeploymentFailureRollup([
        {
          id: 'dep-20',
          status: 'ready',
          environment: 'staging',
          network: 'rinkeby',
          metadata: {
            failureCategory: 'rpc',
            failureOperatorAction: 'inspect-rpc',
          },
        },
      ] as any),
    ).toEqual({
      totalFailures: 0,
      retryableFailures: 0,
      byCategory: [],
      byOperatorAction: [],
      byEnvironment: [],
      byNetwork: [],
    });
  });
});
