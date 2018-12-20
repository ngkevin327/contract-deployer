import { buildValidationDriftSummary } from './validation-drift-summary';

describe('buildValidationDriftSummary', () => {
  it('flags releases with mixed validation outcomes as drifted', () => {
    expect(
      buildValidationDriftSummary([
        {
          releaseId: 'rel-1',
          environment: 'production',
          metadata: {
            validationResult: 'passed',
            validationMode: 'strict',
          },
        },
        {
          releaseId: 'rel-1',
          environment: 'production',
          metadata: {
            validationResult: 'warning',
            validationMode: 'strict',
          },
        },
        {
          releaseId: 'rel-2',
          environment: 'staging',
          metadata: {
            validationResult: 'passed',
            validationMode: 'strict',
          },
        },
      ] as any),
    ).toEqual({
      trackedReleases: 2,
      driftedReleases: 1,
      driftedDeployments: 2,
      missingValidationResults: 0,
      productionDriftedDeployments: 2,
      byRelease: [
        {
          releaseId: 'rel-1',
          deploymentCount: 2,
          environments: ['production'],
          validationResults: ['passed', 'warning'],
          validationModes: ['strict'],
          missingValidationResults: 0,
          attentionLevel: 'critical',
        },
        {
          releaseId: 'rel-2',
          deploymentCount: 1,
          environments: ['staging'],
          validationResults: ['passed'],
          validationModes: ['strict'],
          missingValidationResults: 0,
          attentionLevel: 'steady',
        },
      ],
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          driftedDeployments: 2,
          missingValidationResults: 0,
        },
        {
          environment: 'staging',
          deploymentCount: 1,
          driftedDeployments: 0,
          missingValidationResults: 0,
        },
      ],
      buckets: [
        {
          bucket: 'critical',
          deploymentCount: 2,
          releases: ['rel-1'],
        },
        {
          bucket: 'steady',
          deploymentCount: 1,
          releases: ['rel-2'],
        },
      ],
    });
  });

  it('tracks releases that are missing validation metadata', () => {
    expect(
      buildValidationDriftSummary([
        {
          releaseId: 'rel-10',
          environment: 'staging',
          metadata: {
            validationMode: 'lenient',
          },
        },
      ] as any),
    ).toEqual({
      trackedReleases: 1,
      driftedReleases: 0,
      driftedDeployments: 0,
      missingValidationResults: 1,
      productionDriftedDeployments: 0,
      byRelease: [
        {
          releaseId: 'rel-10',
          deploymentCount: 1,
          environments: ['staging'],
          validationResults: [],
          validationModes: ['lenient'],
          missingValidationResults: 1,
          attentionLevel: 'watch',
        },
      ],
      byEnvironment: [
        {
          environment: 'staging',
          deploymentCount: 1,
          driftedDeployments: 0,
          missingValidationResults: 1,
        },
      ],
      buckets: [
        {
          bucket: 'watch',
          deploymentCount: 1,
          releases: ['rel-10'],
        },
      ],
    });
  });
});
