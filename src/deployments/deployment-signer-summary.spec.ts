import { buildDeploymentSignerSummary } from './deployment-signer-summary';

describe('buildDeploymentSignerSummary', () => {
  it('groups signed deployments by signer alias', () => {
    expect(
      buildDeploymentSignerSummary([
        {
          id: 'dep-1',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            digestFingerprint: 'abc123',
          },
        },
        {
          id: 'dep-2',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            digestFingerprint: 'def456',
          },
        },
        {
          id: 'dep-3',
          signerKeyId: 'alias/deployments-staging-rinkeby',
          metadata: {},
        },
        {
          id: 'dep-4',
          signerKeyId: null,
          metadata: {
            digestFingerprint: 'ignored',
          },
        },
      ] as any),
    ).toEqual({
      totalSignedDeployments: 3,
      deploymentsWithFingerprint: 2,
      bySigner: [
        {
          signerKeyId: 'alias/deployments-production-mainnet',
          count: 2,
          withFingerprint: 2,
        },
        {
          signerKeyId: 'alias/deployments-staging-rinkeby',
          count: 1,
          withFingerprint: 0,
        },
      ],
    });
  });

  it('returns empty buckets when no signer alias was recorded', () => {
    expect(
      buildDeploymentSignerSummary([
        {
          id: 'dep-10',
          signerKeyId: null,
          metadata: {},
        },
      ] as any),
    ).toEqual({
      totalSignedDeployments: 0,
      deploymentsWithFingerprint: 0,
      bySigner: [],
    });
  });

  it('counts only signed deployments that actually carry a digest fingerprint', () => {
    expect(
      buildDeploymentSignerSummary([
        {
          id: 'dep-20',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            digestFingerprint: 'abc123',
          },
        },
        {
          id: 'dep-21',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            digestFingerprint: 12,
          },
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        totalSignedDeployments: 2,
        deploymentsWithFingerprint: 1,
      }),
    );
  });
});
