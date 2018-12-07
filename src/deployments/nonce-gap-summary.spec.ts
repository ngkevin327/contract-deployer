import { buildNonceGapSummary } from './nonce-gap-summary';

describe('buildNonceGapSummary', () => {
  it('summarizes nonce gaps by wallet address', () => {
    expect(
      buildNonceGapSummary([
        {
          id: 'dep-1',
          status: 'ready',
          metadata: {
            walletAddress: '0xaaa',
            reservedNonce: 41,
          },
        },
        {
          id: 'dep-2',
          status: 'broadcasting',
          metadata: {
            walletAddress: '0xaaa',
            reservedNonce: 43,
          },
        },
        {
          id: 'dep-3',
          status: 'confirming',
          metadata: {
            walletAddress: '0xbbb',
            reservedNonce: 5,
          },
        },
        {
          id: 'dep-4',
          status: 'ready',
          metadata: {
            walletAddress: '0xbbb',
            reservedNonce: 6,
          },
        },
      ] as any),
    ).toEqual({
      trackedWallets: 2,
      walletsWithGaps: 1,
      blockedReadyDeployments: 2,
      largestGap: 2,
      attentionWallets: 1,
      byWallet: [
        {
          walletAddress: '0xaaa',
          deploymentCount: 2,
          gapNonce: 42,
          smallestNonce: 41,
          largestNonce: 43,
          blockedReadyDeployments: 1,
          attentionLevel: 'critical',
        },
        {
          walletAddress: '0xbbb',
          deploymentCount: 2,
          gapNonce: null,
          smallestNonce: 5,
          largestNonce: 6,
          blockedReadyDeployments: 1,
          attentionLevel: 'steady',
        },
      ],
      buckets: [
        {
          bucket: 'contiguous',
          deploymentCount: 1,
          wallets: ['0xbbb'],
        },
        {
          bucket: 'gap-detected',
          deploymentCount: 2,
          wallets: ['0xaaa'],
        },
        {
          bucket: 'ready-no-gap',
          deploymentCount: 1,
          wallets: ['0xbbb'],
        },
      ],
    });
  });

  it('ignores deployments without nonce metadata', () => {
    expect(
      buildNonceGapSummary([
        {
          id: 'dep-10',
          status: 'ready',
          metadata: {},
        },
      ] as any),
    ).toEqual({
      trackedWallets: 0,
      walletsWithGaps: 0,
      blockedReadyDeployments: 0,
      largestGap: 0,
      attentionWallets: 0,
      byWallet: [],
      buckets: [],
    });
  });

  it('keeps duplicate nonces from creating false gaps', () => {
    expect(
      buildNonceGapSummary([
        {
          id: 'dep-20',
          status: 'ready',
          metadata: {
            walletAddress: '0xccc',
            reservedNonce: 10,
          },
        },
        {
          id: 'dep-21',
          status: 'broadcasting',
          metadata: {
            walletAddress: '0xccc',
            reservedNonce: 10,
          },
        },
      ] as any),
    ).toEqual({
      trackedWallets: 1,
      walletsWithGaps: 0,
      blockedReadyDeployments: 1,
      largestGap: 0,
      attentionWallets: 0,
      byWallet: [
        {
          walletAddress: '0xccc',
          deploymentCount: 2,
          gapNonce: null,
          smallestNonce: 10,
          largestNonce: 10,
          blockedReadyDeployments: 1,
          attentionLevel: 'steady',
        },
      ],
      buckets: [
        {
          bucket: 'contiguous',
          deploymentCount: 1,
          wallets: ['0xccc'],
        },
        {
          bucket: 'ready-no-gap',
          deploymentCount: 1,
          wallets: ['0xccc'],
        },
      ],
    });
  });

  it('marks wallets for watch when ready work piles up behind contiguous nonces', () => {
    expect(
      buildNonceGapSummary([
        {
          id: 'dep-30',
          status: 'ready',
          metadata: {
            walletAddress: '0xddd',
            reservedNonce: 11,
          },
        },
        {
          id: 'dep-31',
          status: 'ready',
          metadata: {
            walletAddress: '0xddd',
            reservedNonce: 12,
          },
        },
      ] as any),
    ).toEqual({
      trackedWallets: 1,
      walletsWithGaps: 0,
      blockedReadyDeployments: 2,
      largestGap: 1,
      attentionWallets: 1,
      byWallet: [
        {
          walletAddress: '0xddd',
          deploymentCount: 2,
          gapNonce: null,
          smallestNonce: 11,
          largestNonce: 12,
          blockedReadyDeployments: 2,
          attentionLevel: 'watch',
        },
      ],
      buckets: [
        {
          bucket: 'ready-no-gap',
          deploymentCount: 2,
          wallets: ['0xddd'],
        },
      ],
    });
  });
});
