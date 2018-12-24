import { buildCompletionWindowSummary } from './completion-window-summary';

describe('buildCompletionWindowSummary', () => {
  it('summarizes completion timing by environment', () => {
    expect(
      buildCompletionWindowSummary([
        {
          status: 'succeeded',
          environment: 'production',
          network: 'mainnet',
          createdAt: new Date('2018-12-01T10:00:00.000Z'),
          metadata: {
            confirmedAt: '2018-12-01T10:18:00.000Z',
          },
        },
        {
          status: 'failed',
          environment: 'production',
          network: 'mainnet',
          createdAt: new Date('2018-12-01T11:00:00.000Z'),
          updatedAt: new Date('2018-12-01T11:42:00.000Z'),
          metadata: {},
        },
        {
          status: 'succeeded',
          environment: 'staging',
          network: 'rinkeby',
          createdAt: new Date('2018-12-01T12:00:00.000Z'),
          metadata: {
            confirmedAt: '2018-12-01T12:08:00.000Z',
          },
        },
      ] as any),
    ).toEqual({
      completedDeployments: 3,
      averageCompletionMinutes: 22.7,
      slowCompletions: 1,
      unknownCompletionTimes: 0,
      productionSlowCompletions: 1,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          averageCompletionMinutes: 30,
          slowCompletions: 1,
          unknownCompletionTimes: 0,
        },
        {
          environment: 'staging',
          deploymentCount: 1,
          averageCompletionMinutes: 8,
          slowCompletions: 0,
          unknownCompletionTimes: 0,
        },
      ],
      byNetwork: [
        {
          network: 'mainnet',
          deploymentCount: 2,
          slowCompletions: 1,
          unknownCompletionTimes: 0,
        },
        {
          network: 'rinkeby',
          deploymentCount: 1,
          slowCompletions: 0,
          unknownCompletionTimes: 0,
        },
      ],
      buckets: [
        {
          bucket: 'slow',
          deploymentCount: 2,
          environments: ['production'],
        },
        {
          bucket: 'steady',
          deploymentCount: 1,
          environments: ['staging'],
        },
      ],
    });
  });

  it('tracks completed deployments without reliable timestamps', () => {
    expect(
      buildCompletionWindowSummary([
        {
          status: 'failed',
          environment: 'staging',
          network: 'rinkeby',
          createdAt: new Date('2018-12-01T12:00:00.000Z'),
          metadata: {},
        },
      ] as any),
    ).toEqual({
      completedDeployments: 1,
      averageCompletionMinutes: 0,
      slowCompletions: 0,
      unknownCompletionTimes: 1,
      productionSlowCompletions: 0,
      byEnvironment: [
        {
          environment: 'staging',
          deploymentCount: 1,
          averageCompletionMinutes: 0,
          slowCompletions: 0,
          unknownCompletionTimes: 1,
        },
      ],
      byNetwork: [
        {
          network: 'rinkeby',
          deploymentCount: 1,
          slowCompletions: 0,
          unknownCompletionTimes: 1,
        },
      ],
      buckets: [
        {
          bucket: 'unknown',
          deploymentCount: 1,
          environments: ['staging'],
        },
      ],
    });
  });
});
