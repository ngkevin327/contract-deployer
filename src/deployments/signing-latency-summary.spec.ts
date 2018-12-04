import { buildSigningLatencySummary } from './signing-latency-summary';

describe('buildSigningLatencySummary', () => {
  it('summarizes signing latency by signer', () => {
    expect(
      buildSigningLatencySummary([
        {
          id: 'dep-1',
          signerKeyId: 'kms-prod',
          createdAt: new Date('2018-12-03T14:00:00.000Z'),
          metadata: {
            signedAt: '2018-12-03T14:02:00.000Z',
          },
        },
        {
          id: 'dep-2',
          signerKeyId: 'kms-prod',
          createdAt: new Date('2018-12-03T14:00:00.000Z'),
          metadata: {
            signedAt: '2018-12-03T14:16:00.000Z',
          },
        },
        {
          id: 'dep-3',
          signerKeyId: 'kms-staging',
          createdAt: new Date('2018-12-03T14:05:00.000Z'),
          metadata: {
            signedAt: '2018-12-03T14:08:00.000Z',
          },
        },
      ] as any),
    ).toEqual({
      signedDeployments: 3,
      delayedSigningDeployments: 1,
      unknownSignedAt: 0,
      averageSigningMinutes: 7,
      bySigner: [
        {
          signerKeyId: 'kms-prod',
          deploymentCount: 2,
          delayedSigningDeployments: 1,
          averageSigningMinutes: 9,
          unknownSignedAt: 0,
        },
        {
          signerKeyId: 'kms-staging',
          deploymentCount: 1,
          delayedSigningDeployments: 0,
          averageSigningMinutes: 3,
          unknownSignedAt: 0,
        },
      ],
      buckets: [
        {
          bucket: 'delayed',
          deploymentCount: 1,
          signers: ['kms-prod'],
        },
        {
          bucket: 'fast',
          deploymentCount: 1,
          signers: ['kms-prod'],
        },
        {
          bucket: 'steady',
          deploymentCount: 1,
          signers: ['kms-staging'],
        },
      ],
    });
  });

  it('tracks signed rows that never persisted a signing timestamp', () => {
    expect(
      buildSigningLatencySummary([
        {
          id: 'dep-10',
          signerKeyId: 'kms-prod',
          createdAt: new Date('2018-12-03T14:00:00.000Z'),
          metadata: {},
        },
      ] as any),
    ).toEqual({
      signedDeployments: 1,
      delayedSigningDeployments: 0,
      unknownSignedAt: 1,
      averageSigningMinutes: 0,
      bySigner: [
        {
          signerKeyId: 'kms-prod',
          deploymentCount: 1,
          delayedSigningDeployments: 0,
          averageSigningMinutes: 0,
          unknownSignedAt: 1,
        },
      ],
      buckets: [
        {
          bucket: 'unknown',
          deploymentCount: 1,
          signers: ['kms-prod'],
        },
      ],
    });
  });

  it('treats negative signing durations as zero minutes', () => {
    expect(
      buildSigningLatencySummary([
        {
          id: 'dep-20',
          signerKeyId: 'kms-dev',
          createdAt: new Date('2018-12-03T14:10:00.000Z'),
          metadata: {
            signedAt: '2018-12-03T14:08:00.000Z',
          },
        },
      ] as any),
    ).toEqual({
      signedDeployments: 1,
      delayedSigningDeployments: 0,
      unknownSignedAt: 0,
      averageSigningMinutes: 0,
      bySigner: [
        {
          signerKeyId: 'kms-dev',
          deploymentCount: 1,
          delayedSigningDeployments: 0,
          averageSigningMinutes: 0,
          unknownSignedAt: 0,
        },
      ],
      buckets: [
        {
          bucket: 'fast',
          deploymentCount: 1,
          signers: ['kms-dev'],
        },
      ],
    });
  });
});
