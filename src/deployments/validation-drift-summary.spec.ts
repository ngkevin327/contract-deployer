import { buildValidationDriftSummary } from './validation-drift-summary';

describe('buildValidationDriftSummary', () => {
  it('flags releases with mixed validation outcomes as drifted', () => {
    expect(
      buildValidationDriftSummary([
        {
          releaseId: 'rel-1',
          metadata: {
            validationResult: 'passed',
            validationMode: 'strict',
          },
        },
        {
          releaseId: 'rel-1',
          metadata: {
            validationResult: 'warning',
            validationMode: 'strict',
          },
        },
        {
          releaseId: 'rel-2',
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
      byRelease: [
        {
          releaseId: 'rel-1',
          deploymentCount: 2,
          validationResults: ['passed', 'warning'],
          validationModes: ['strict'],
          missingValidationResults: 0,
          attentionLevel: 'critical',
        },
        {
          releaseId: 'rel-2',
          deploymentCount: 1,
          validationResults: ['passed'],
          validationModes: ['strict'],
          missingValidationResults: 0,
          attentionLevel: 'steady',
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
      byRelease: [
        {
          releaseId: 'rel-10',
          deploymentCount: 1,
          validationResults: [],
          validationModes: ['lenient'],
          missingValidationResults: 1,
          attentionLevel: 'watch',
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
