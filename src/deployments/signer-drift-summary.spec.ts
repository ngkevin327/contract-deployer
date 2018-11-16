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
            signerAlgorithm: 'ECDSA_SHA_256',
          },
        },
        {
          id: 'dep-2',
          environment: 'production',
          signerKeyId: 'kms-prod',
          metadata: {
            digestFingerprint: 'xyz',
            signingIntent: 'deploy-release',
            signerAlgorithm: 'ECDSA_SHA_256',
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
      missingAlgorithm: 1,
      bySigner: [
        {
          signerKeyId: 'kms-prod',
          deploymentCount: 2,
          digestCount: 2,
          missingSigningIntent: 0,
          algorithms: ['ECDSA_SHA_256'],
        },
        {
          signerKeyId: 'kms-staging',
          deploymentCount: 1,
          digestCount: 1,
          missingSigningIntent: 1,
          algorithms: [],
        },
      ],
      byAlgorithm: [
        {
          algorithm: 'ECDSA_SHA_256',
          deploymentCount: 2,
          signerKeys: ['kms-prod'],
        },
        {
          algorithm: 'unknown',
          deploymentCount: 1,
          signerKeys: ['kms-staging'],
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
            signerAlgorithm: 'ECDSA_SHA_256',
          },
        },
      ] as any),
    ).toEqual({
      totalSignedDeployments: 1,
      signerKeyCount: 1,
      digestMismatches: 0,
      missingSigningIntent: 0,
      missingAlgorithm: 0,
      bySigner: [
        {
          signerKeyId: 'kms-dev',
          deploymentCount: 1,
          digestCount: 0,
          missingSigningIntent: 0,
          algorithms: ['ECDSA_SHA_256'],
        },
      ],
      byAlgorithm: [
        {
          algorithm: 'ECDSA_SHA_256',
          deploymentCount: 1,
          signerKeys: ['kms-dev'],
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

  it('classifies missing algorithms before treating rows as healthy', () => {
    expect(
      buildSignerDriftSummary([
        {
          id: 'dep-20',
          environment: 'production',
          signerKeyId: 'kms-prod',
          metadata: {
            digestFingerprint: 'digest-1',
            signingIntent: 'deploy-release',
          },
        },
      ] as any),
    ).toEqual({
      totalSignedDeployments: 1,
      signerKeyCount: 1,
      digestMismatches: 0,
      missingSigningIntent: 0,
      missingAlgorithm: 1,
      bySigner: [
        {
          signerKeyId: 'kms-prod',
          deploymentCount: 1,
          digestCount: 1,
          missingSigningIntent: 0,
          algorithms: [],
        },
      ],
      byAlgorithm: [
        {
          algorithm: 'unknown',
          deploymentCount: 1,
          signerKeys: ['kms-prod'],
        },
      ],
      buckets: [
        {
          bucket: 'missing-algorithm',
          deploymentCount: 1,
          environments: ['production'],
        },
      ],
    });
  });
});
