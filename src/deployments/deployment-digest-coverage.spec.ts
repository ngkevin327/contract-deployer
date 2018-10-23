import { buildDeploymentDigestCoverage } from './deployment-digest-coverage';

describe('buildDeploymentDigestCoverage', () => {
  it('counts digest fingerprint coverage by environment and signer', () => {
    expect(
      buildDeploymentDigestCoverage([
        {
          id: 'dep-1',
          environment: 'production',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            digestFingerprint: 'abc123',
          },
        },
        {
          id: 'dep-2',
          environment: 'production',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {},
        },
        {
          id: 'dep-3',
          environment: 'staging',
          signerKeyId: 'alias/deployments-staging-rinkeby',
          metadata: {
            digestFingerprint: 'def456',
          },
        },
        {
          id: 'dep-4',
          environment: 'staging',
          signerKeyId: null,
          metadata: {
            digestFingerprint: 'ignored',
          },
        },
      ] as any),
    ).toEqual({
      totalSignedDeployments: 3,
      withDigestFingerprint: 2,
      withoutDigestFingerprint: 1,
      byEnvironment: [
        {
          environment: 'production',
          totalSignedDeployments: 2,
          withDigestFingerprint: 1,
          withoutDigestFingerprint: 1,
        },
        {
          environment: 'staging',
          totalSignedDeployments: 1,
          withDigestFingerprint: 1,
          withoutDigestFingerprint: 0,
        },
      ],
      bySigner: [
        {
          signerKeyId: 'alias/deployments-production-mainnet',
          totalSignedDeployments: 2,
          withDigestFingerprint: 1,
          withoutDigestFingerprint: 1,
        },
        {
          signerKeyId: 'alias/deployments-staging-rinkeby',
          totalSignedDeployments: 1,
          withDigestFingerprint: 1,
          withoutDigestFingerprint: 0,
        },
      ],
    });
  });

  it('returns empty buckets when there are no signed deployments', () => {
    expect(
      buildDeploymentDigestCoverage([
        {
          id: 'dep-10',
          environment: 'staging',
          signerKeyId: null,
          metadata: {},
        },
      ] as any),
    ).toEqual({
      totalSignedDeployments: 0,
      withDigestFingerprint: 0,
      withoutDigestFingerprint: 0,
      byEnvironment: [],
      bySigner: [],
    });
  });

  it('treats malformed fingerprint values as missing coverage', () => {
    expect(
      buildDeploymentDigestCoverage([
        {
          id: 'dep-20',
          environment: 'production',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            digestFingerprint: 42,
          },
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        totalSignedDeployments: 1,
        withDigestFingerprint: 0,
        withoutDigestFingerprint: 1,
      }),
    );
  });
});
