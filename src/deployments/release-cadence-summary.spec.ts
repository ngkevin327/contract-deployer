import { buildReleaseCadenceSummary } from './release-cadence-summary';

describe('buildReleaseCadenceSummary', () => {
  it('summarizes deployment cadence by release', () => {
    expect(
      buildReleaseCadenceSummary([
        {
          releaseId: 'rel-1',
          environment: 'production',
          createdAt: new Date('2018-12-18T14:00:00.000Z'),
        },
        {
          releaseId: 'rel-1',
          environment: 'staging',
          createdAt: new Date('2018-12-18T14:20:00.000Z'),
        },
        {
          releaseId: 'rel-2',
          environment: 'production',
          createdAt: new Date('2018-12-18T14:00:00.000Z'),
        },
        {
          releaseId: 'rel-2',
          environment: 'production',
          createdAt: new Date('2018-12-18T14:05:00.000Z'),
        },
        {
          releaseId: 'rel-2',
          environment: 'production',
          createdAt: new Date('2018-12-18T14:10:00.000Z'),
        },
      ] as any),
    ).toEqual({
      trackedReleases: 2,
      multiEnvironmentReleases: 1,
      averageDeploymentsPerRelease: 2.5,
      burstReleases: 1,
      productionHeavyReleases: 1,
      byRelease: [
        {
          releaseId: 'rel-1',
          deploymentCount: 2,
          environments: ['production', 'staging'],
          firstCreatedAt: new Date('2018-12-18T14:00:00.000Z'),
          lastCreatedAt: new Date('2018-12-18T14:20:00.000Z'),
          spreadMinutes: 20,
          productionDeployments: 1,
          attentionLevel: 'shared',
        },
        {
          releaseId: 'rel-2',
          deploymentCount: 3,
          environments: ['production'],
          firstCreatedAt: new Date('2018-12-18T14:00:00.000Z'),
          lastCreatedAt: new Date('2018-12-18T14:10:00.000Z'),
          spreadMinutes: 10,
          productionDeployments: 3,
          attentionLevel: 'burst',
        },
      ],
      buckets: [
        {
          bucket: 'non-production',
          deploymentCount: 1,
          releases: ['rel-1'],
        },
        {
          bucket: 'production-active',
          deploymentCount: 4,
          releases: ['rel-1', 'rel-2'],
        },
      ],
    });
  });

  it('keeps single deployment releases steady', () => {
    expect(
      buildReleaseCadenceSummary([
        {
          releaseId: 'rel-10',
          environment: 'development',
          createdAt: new Date('2018-12-18T14:00:00.000Z'),
        },
      ] as any),
    ).toEqual({
      trackedReleases: 1,
      multiEnvironmentReleases: 0,
      averageDeploymentsPerRelease: 1,
      burstReleases: 0,
      productionHeavyReleases: 0,
      byRelease: [
        {
          releaseId: 'rel-10',
          deploymentCount: 1,
          environments: ['development'],
          firstCreatedAt: new Date('2018-12-18T14:00:00.000Z'),
          lastCreatedAt: new Date('2018-12-18T14:00:00.000Z'),
          spreadMinutes: 0,
          productionDeployments: 0,
          attentionLevel: 'steady',
        },
      ],
      buckets: [
        {
          bucket: 'non-production',
          deploymentCount: 1,
          releases: ['rel-10'],
        },
      ],
    });
  });

  it('marks production-heavy releases even when they are not bursty', () => {
    expect(
      buildReleaseCadenceSummary([
        {
          releaseId: 'rel-20',
          environment: 'production',
          createdAt: new Date('2018-12-18T14:00:00.000Z'),
        },
        {
          releaseId: 'rel-20',
          environment: 'production',
          createdAt: new Date('2018-12-18T15:00:00.000Z'),
        },
      ] as any),
    ).toEqual({
      trackedReleases: 1,
      multiEnvironmentReleases: 0,
      averageDeploymentsPerRelease: 2,
      burstReleases: 0,
      productionHeavyReleases: 1,
      byRelease: [
        {
          releaseId: 'rel-20',
          deploymentCount: 2,
          environments: ['production'],
          firstCreatedAt: new Date('2018-12-18T14:00:00.000Z'),
          lastCreatedAt: new Date('2018-12-18T15:00:00.000Z'),
          spreadMinutes: 60,
          productionDeployments: 2,
          attentionLevel: 'production-heavy',
        },
      ],
      buckets: [
        {
          bucket: 'production-active',
          deploymentCount: 2,
          releases: ['rel-20'],
        },
      ],
    });
  });
});
