import { buildManifestDriftSummary } from './manifest-drift-summary';

describe('buildManifestDriftSummary', () => {
  it('summarizes release-level manifest drift', () => {
    expect(
      buildManifestDriftSummary([
        {
          id: 'dep-1',
          releaseId: 'rel-1',
          metadata: {
            manifestVersion: 'v12',
            manifestDigest: 'abc',
          },
        },
        {
          id: 'dep-2',
          releaseId: 'rel-1',
          metadata: {
            manifestVersion: 'v13',
            manifestDigest: 'def',
          },
        },
        {
          id: 'dep-3',
          releaseId: 'rel-2',
          metadata: {
            manifestVersion: 'v4',
            manifestDigest: 'xyz',
          },
        },
      ] as any),
    ).toEqual({
      trackedReleases: 2,
      driftedReleases: 1,
      driftedDeployments: 2,
      missingManifestVersions: 0,
      missingManifestDigests: 0,
      byRelease: [
        {
          releaseId: 'rel-1',
          deploymentCount: 2,
          manifestVersionCount: 2,
          manifestDigestCount: 2,
          missingManifestVersions: 0,
          missingManifestDigests: 0,
          attentionLevel: 'critical',
        },
        {
          releaseId: 'rel-2',
          deploymentCount: 1,
          manifestVersionCount: 1,
          manifestDigestCount: 1,
          missingManifestVersions: 0,
          missingManifestDigests: 0,
          attentionLevel: 'steady',
        },
      ],
      buckets: [
        {
          bucket: 'tracked-manifest',
          deploymentCount: 3,
          releases: ['rel-1', 'rel-2'],
        },
      ],
    });
  });

  it('tracks missing manifest fields separately from drift', () => {
    expect(
      buildManifestDriftSummary([
        {
          id: 'dep-10',
          releaseId: 'rel-10',
          metadata: {
            manifestDigest: 'abc',
          },
        },
        {
          id: 'dep-11',
          releaseId: 'rel-10',
          metadata: {},
        },
      ] as any),
    ).toEqual({
      trackedReleases: 1,
      driftedReleases: 0,
      driftedDeployments: 0,
      missingManifestVersions: 2,
      missingManifestDigests: 1,
      byRelease: [
        {
          releaseId: 'rel-10',
          deploymentCount: 2,
          manifestVersionCount: 0,
          manifestDigestCount: 1,
          missingManifestVersions: 2,
          missingManifestDigests: 1,
          attentionLevel: 'critical',
        },
      ],
      buckets: [
        {
          bucket: 'missing-manifest',
          deploymentCount: 1,
          releases: ['rel-10'],
        },
        {
          bucket: 'partial-manifest',
          deploymentCount: 1,
          releases: ['rel-10'],
        },
      ],
    });
  });

  it('treats missing digests without version drift as watch-level attention', () => {
    expect(
      buildManifestDriftSummary([
        {
          id: 'dep-20',
          releaseId: 'rel-20',
          metadata: {
            manifestVersion: 'v7',
          },
        },
      ] as any),
    ).toEqual({
      trackedReleases: 1,
      driftedReleases: 0,
      driftedDeployments: 0,
      missingManifestVersions: 0,
      missingManifestDigests: 1,
      byRelease: [
        {
          releaseId: 'rel-20',
          deploymentCount: 1,
          manifestVersionCount: 1,
          manifestDigestCount: 0,
          missingManifestVersions: 0,
          missingManifestDigests: 1,
          attentionLevel: 'watch',
        },
      ],
      buckets: [
        {
          bucket: 'partial-manifest',
          deploymentCount: 1,
          releases: ['rel-20'],
        },
      ],
    });
  });
});
