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
          createdAt: new Date('2018-10-11T08:35:00-05:00'),
          updatedAt: new Date('2018-10-11T08:40:00-05:00'),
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
          createdAt: new Date('2018-10-11T08:50:00-05:00'),
          updatedAt: new Date('2018-10-11T08:55:00-05:00'),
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
          createdAt: new Date('2018-10-11T09:00:00-05:00'),
          updatedAt: new Date('2018-10-11T09:10:00-05:00'),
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
          createdAt: new Date('2018-10-11T09:12:00-05:00'),
          updatedAt: new Date('2018-10-11T09:12:00-05:00'),
        },
      ] as any),
    ).toEqual({
      totalFailures: 3,
      retryableFailures: 2,
      oldestFailureAt: new Date('2018-10-11T08:40:00-05:00'),
      newestFailureAt: new Date('2018-10-11T09:10:00-05:00'),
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
      retryableByEnvironment: [
        {
          environment: 'production',
          count: 1,
        },
        {
          environment: 'staging',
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
          createdAt: new Date('2018-10-11T10:00:00-05:00'),
          updatedAt: new Date('2018-10-11T10:00:00-05:00'),
        },
        {
          id: 'dep-11',
          status: 'failed',
          environment: 'staging',
          network: 'rinkeby',
          metadata: null,
          createdAt: new Date('2018-10-11T10:05:00-05:00'),
          updatedAt: new Date('2018-10-11T10:05:00-05:00'),
        },
      ] as any),
    ).toEqual({
      totalFailures: 2,
      retryableFailures: 0,
      oldestFailureAt: new Date('2018-10-11T10:00:00-05:00'),
      newestFailureAt: new Date('2018-10-11T10:05:00-05:00'),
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
      retryableByEnvironment: [],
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
      oldestFailureAt: null,
      newestFailureAt: null,
      byCategory: [],
      byOperatorAction: [],
      byEnvironment: [],
      byNetwork: [],
      retryableByEnvironment: [],
    });
  });

  it('prefers updatedAt over createdAt when tracking failure boundaries', () => {
    expect(
      buildDeploymentFailureRollup([
        {
          id: 'dep-30',
          status: 'failed',
          environment: 'production',
          network: 'mainnet',
          metadata: {
            failureCategory: 'rpc',
            retryableFailure: true,
          },
          createdAt: new Date('2018-10-11T08:00:00-05:00'),
          updatedAt: new Date('2018-10-11T08:45:00-05:00'),
        },
        {
          id: 'dep-31',
          status: 'failed',
          environment: 'production',
          network: 'mainnet',
          metadata: {
            failureCategory: 'rpc',
            retryableFailure: false,
          },
          createdAt: new Date('2018-10-11T08:10:00-05:00'),
          updatedAt: new Date('2018-10-11T09:15:00-05:00'),
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        oldestFailureAt: new Date('2018-10-11T08:45:00-05:00'),
        newestFailureAt: new Date('2018-10-11T09:15:00-05:00'),
      }),
    );
  });
});
