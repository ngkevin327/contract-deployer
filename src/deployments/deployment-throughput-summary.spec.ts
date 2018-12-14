import { buildDeploymentThroughputSummary } from './deployment-throughput-summary';

describe('buildDeploymentThroughputSummary', () => {
  it('summarizes completion and active throughput by environment', () => {
    expect(
      buildDeploymentThroughputSummary([
        {
          id: 'dep-1',
          environment: 'production',
          status: 'succeeded',
          createdAt: new Date('2018-12-14T14:00:00.000Z'),
          updatedAt: new Date('2018-12-14T14:12:00.000Z'),
          lastTransitionAt: new Date('2018-12-14T14:12:00.000Z'),
        },
        {
          id: 'dep-2',
          environment: 'production',
          status: 'failed',
          createdAt: new Date('2018-12-14T14:00:00.000Z'),
          updatedAt: new Date('2018-12-14T14:20:00.000Z'),
          lastTransitionAt: new Date('2018-12-14T14:20:00.000Z'),
        },
        {
          id: 'dep-3',
          environment: 'staging',
          status: 'ready',
          createdAt: new Date('2018-12-14T14:00:00.000Z'),
          updatedAt: new Date('2018-12-14T15:00:00.000Z'),
          lastTransitionAt: new Date('2018-12-14T14:20:00.000Z'),
        },
      ] as any),
    ).toEqual({
      totalDeployments: 3,
      completedDeployments: 1,
      failedDeployments: 1,
      activeDeployments: 1,
      averageCompletionMinutes: 16,
      stalledActiveDeployments: 1,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          completedDeployments: 1,
          failedDeployments: 1,
          activeDeployments: 0,
          averageCompletionMinutes: 16,
          stalledActiveDeployments: 0,
        },
        {
          environment: 'staging',
          deploymentCount: 1,
          completedDeployments: 0,
          failedDeployments: 0,
          activeDeployments: 1,
          averageCompletionMinutes: 0,
          stalledActiveDeployments: 1,
        },
      ],
      buckets: [
        {
          bucket: 'completed',
          deploymentCount: 1,
          environments: ['production'],
        },
        {
          bucket: 'failed',
          deploymentCount: 1,
          environments: ['production'],
        },
        {
          bucket: 'stalled-active',
          deploymentCount: 1,
          environments: ['staging'],
        },
      ],
    });
  });

  it('keeps averages at zero when no deployment has completed', () => {
    expect(
      buildDeploymentThroughputSummary([
        {
          id: 'dep-10',
          environment: 'development',
          status: 'pending',
          createdAt: new Date('2018-12-14T14:00:00.000Z'),
          updatedAt: new Date('2018-12-14T14:10:00.000Z'),
          lastTransitionAt: new Date('2018-12-14T14:05:00.000Z'),
        },
      ] as any),
    ).toEqual({
      totalDeployments: 1,
      completedDeployments: 0,
      failedDeployments: 0,
      activeDeployments: 1,
      averageCompletionMinutes: 0,
      stalledActiveDeployments: 0,
      byEnvironment: [
        {
          environment: 'development',
          deploymentCount: 1,
          completedDeployments: 0,
          failedDeployments: 0,
          activeDeployments: 1,
          averageCompletionMinutes: 0,
          stalledActiveDeployments: 0,
        },
      ],
      buckets: [
        {
          bucket: 'active',
          deploymentCount: 1,
          environments: ['development'],
        },
      ],
    });
  });

  it('treats negative completion durations as zero minutes', () => {
    expect(
      buildDeploymentThroughputSummary([
        {
          id: 'dep-20',
          environment: 'production',
          status: 'succeeded',
          createdAt: new Date('2018-12-14T14:10:00.000Z'),
          updatedAt: new Date('2018-12-14T14:05:00.000Z'),
          lastTransitionAt: new Date('2018-12-14T14:05:00.000Z'),
        },
      ] as any),
    ).toEqual({
      totalDeployments: 1,
      completedDeployments: 1,
      failedDeployments: 0,
      activeDeployments: 0,
      averageCompletionMinutes: 0,
      stalledActiveDeployments: 0,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 1,
          completedDeployments: 1,
          failedDeployments: 0,
          activeDeployments: 0,
          averageCompletionMinutes: 0,
          stalledActiveDeployments: 0,
        },
      ],
      buckets: [
        {
          bucket: 'completed',
          deploymentCount: 1,
          environments: ['production'],
        },
      ],
    });
  });
});
