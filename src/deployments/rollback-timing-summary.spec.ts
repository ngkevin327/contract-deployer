import { buildRollbackTimingSummary } from './rollback-timing-summary';

describe('buildRollbackTimingSummary', () => {
  it('summarizes rollback timing by environment', () => {
    expect(
      buildRollbackTimingSummary([
        {
          id: 'dep-1',
          environment: 'production',
          status: 'rolling_back',
          metadata: {
            rollbackStartedAt: '2018-12-13T14:00:00.000Z',
            rollbackCompletedAt: '2018-12-13T14:12:00.000Z',
          },
        },
        {
          id: 'dep-2',
          environment: 'production',
          status: 'rolling_back',
          metadata: {
            rollbackStartedAt: '2018-12-13T14:00:00.000Z',
            rollbackCompletedAt: '2018-12-13T14:25:00.000Z',
          },
        },
        {
          id: 'dep-3',
          environment: 'staging',
          status: 'rolling_back',
          metadata: {
            rollbackStartedAt: '2018-12-13T14:05:00.000Z',
          },
        },
      ] as any),
    ).toEqual({
      rollbackDeployments: 3,
      completedRollbacks: 2,
      delayedRollbacks: 1,
      averageRollbackMinutes: 18.5,
      unknownRollbackEndings: 1,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          completedRollbacks: 2,
          delayedRollbacks: 1,
          averageRollbackMinutes: 18.5,
          unknownRollbackEndings: 0,
        },
        {
          environment: 'staging',
          deploymentCount: 1,
          completedRollbacks: 0,
          delayedRollbacks: 0,
          averageRollbackMinutes: 0,
          unknownRollbackEndings: 1,
        },
      ],
      buckets: [
        {
          bucket: 'completed',
          deploymentCount: 1,
          environments: ['production'],
        },
        {
          bucket: 'delayed',
          deploymentCount: 1,
          environments: ['production'],
        },
        {
          bucket: 'incomplete',
          deploymentCount: 1,
          environments: ['staging'],
        },
      ],
    });
  });

  it('ignores deployments outside rollback timing', () => {
    expect(
      buildRollbackTimingSummary([
        {
          id: 'dep-10',
          environment: 'production',
          status: 'failed',
          metadata: {},
        },
      ] as any),
    ).toEqual({
      rollbackDeployments: 0,
      completedRollbacks: 0,
      delayedRollbacks: 0,
      averageRollbackMinutes: 0,
      unknownRollbackEndings: 0,
      byEnvironment: [],
      buckets: [],
    });
  });

  it('treats negative rollback durations as zero minutes', () => {
    expect(
      buildRollbackTimingSummary([
        {
          id: 'dep-20',
          environment: 'development',
          status: 'rolling_back',
          metadata: {
            rollbackStartedAt: '2018-12-13T14:10:00.000Z',
            rollbackCompletedAt: '2018-12-13T14:05:00.000Z',
          },
        },
      ] as any),
    ).toEqual({
      rollbackDeployments: 1,
      completedRollbacks: 1,
      delayedRollbacks: 0,
      averageRollbackMinutes: 0,
      unknownRollbackEndings: 0,
      byEnvironment: [
        {
          environment: 'development',
          deploymentCount: 1,
          completedRollbacks: 1,
          delayedRollbacks: 0,
          averageRollbackMinutes: 0,
          unknownRollbackEndings: 0,
        },
      ],
      buckets: [
        {
          bucket: 'completed',
          deploymentCount: 1,
          environments: ['development'],
        },
      ],
    });
  });
});
