import { buildSignerDriftSummary } from './signer-drift-summary';

describe('buildSignerDriftSummary', () => {
  it('summarizes signer drift and missing signing intent', () => {
    expect(
      buildSignerDriftSummary([
        {
          id: 'dep-1',
          environment: 'production',
          signerKeyId: 'kms-prod',
          metadata: {
            digestFingerprint: 'abc',
            signingIntent: 'deploy-release',
          },
        },
        {
          id: 'dep-2',
          environment: 'production',
          signerKeyId: 'kms-prod',
          metadata: {
            digestFingerprint: 'xyz',
            signingIntent: 'deploy-release',
          },
        },
        {
          id: 'dep-3',
          environment: 'staging',
          signerKeyId: 'kms-staging',
          metadata: {
            digestFingerprint: 'xyz',
          },
        },
      ] as any),
    ).toEqual({
      totalSignedDeployments: 3,
      signerKeyCount: 2,
      digestMismatches: 1,
      missingSigningIntent: 1,
      bySigner: [
        {
          signerKeyId: 'kms-prod',
          deploymentCount: 2,
          digestCount: 2,
          missingSigningIntent: 0,
        },
        {
          signerKeyId: 'kms-staging',
          deploymentCount: 1,
          digestCount: 1,
          missingSigningIntent: 1,
        },
      ],
      buckets: [
        {
          bucket: 'healthy',
          deploymentCount: 2,
          environments: ['production'],
        },
        {
          bucket: 'missing-intent',
          deploymentCount: 1,
          environments: ['staging'],
        },
      ],
    });
  });

  it('marks missing digests separately', () => {
    expect(
      buildSignerDriftSummary([
        {
          id: 'dep-10',
          environment: 'sandbox',
          signerKeyId: 'kms-dev',
          metadata: {
            signingIntent: 'deploy-release',
          },
        },
      ] as any),
    ).toEqual({
      totalSignedDeployments: 1,
      signerKeyCount: 1,
      digestMismatches: 0,
      missingSigningIntent: 0,
      bySigner: [
        {
          signerKeyId: 'kms-dev',
          deploymentCount: 1,
          digestCount: 0,
          missingSigningIntent: 0,
        },
      ],
      buckets: [
        {
          bucket: 'missing-digest',
          deploymentCount: 1,
          environments: ['sandbox'],
        },
      ],
    });
  });
});
