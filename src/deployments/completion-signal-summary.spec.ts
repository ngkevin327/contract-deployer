import { buildCompletionSignalSummary } from './completion-signal-summary';

describe('buildCompletionSignalSummary', () => {
  it('summarizes confirmed and failed completion signals', () => {
    expect(
      buildCompletionSignalSummary([
        {
          id: 'dep-1',
          releaseId: 'rel-1',
          status: 'succeeded',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            confirmedAt: '2018-11-07T12:00:00.000Z',
            confirmedBlockNumber: 100,
            phase: 'confirmed',
          },
        },
        {
          id: 'dep-2',
          releaseId: 'rel-2',
          status: 'failed',
          signerKeyId: 'alias/deployments-staging-rinkeby',
          updatedAt: new Date('2018-11-07T08:15:00-05:00'),
          metadata: {},
        },
        {
          id: 'dep-3',
          releaseId: 'rel-1',
          status: 'succeeded',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            phase: 'confirmed',
          },
        },
      ] as any),
    ).toEqual({
      totalCompletions: 3,
      confirmedCompletions: 2,
      failedCompletions: 1,
      completionsWithoutTimestamp: 1,
      bySigner: [
        {
          signerKeyId: 'alias/deployments-production-mainnet',
          deploymentCount: 2,
          confirmedCompletions: 2,
          failedCompletions: 0,
          completionsWithoutTimestamp: 1,
        },
        {
          signerKeyId: 'alias/deployments-staging-rinkeby',
          deploymentCount: 1,
          confirmedCompletions: 0,
          failedCompletions: 1,
          completionsWithoutTimestamp: 0,
        },
      ],
      byRelease: [
        {
          releaseId: 'rel-1',
          deploymentCount: 2,
          finalPhases: ['confirmed'],
          signerKeyIds: ['alias/deployments-production-mainnet'],
        },
        {
          releaseId: 'rel-2',
          deploymentCount: 1,
          finalPhases: ['failed'],
          signerKeyIds: ['alias/deployments-staging-rinkeby'],
        },
      ],
    });
  });

  it('keeps unknown signer and release buckets when metadata is missing', () => {
    expect(
      buildCompletionSignalSummary([
        {
          id: 'dep-10',
          status: 'failed',
          signerKeyId: null,
          updatedAt: new Date('2018-11-07T08:15:00-05:00'),
          metadata: {},
        },
      ] as any),
    ).toEqual({
      totalCompletions: 1,
      confirmedCompletions: 0,
      failedCompletions: 1,
      completionsWithoutTimestamp: 0,
      bySigner: [
        {
          signerKeyId: 'unknown',
          deploymentCount: 1,
          confirmedCompletions: 0,
          failedCompletions: 1,
          completionsWithoutTimestamp: 0,
        },
      ],
      byRelease: [
        {
          releaseId: 'unknown',
          deploymentCount: 1,
          finalPhases: ['failed'],
          signerKeyIds: [],
        },
      ],
    });
  });

  it('returns empty aggregates when there are no completion signals', () => {
    expect(
      buildCompletionSignalSummary([
        {
          id: 'dep-20',
          status: 'pending',
          metadata: {},
        },
      ] as any),
    ).toEqual({
      totalCompletions: 0,
      confirmedCompletions: 0,
      failedCompletions: 0,
      completionsWithoutTimestamp: 0,
      bySigner: [],
      byRelease: [],
    });
  });

  it('excludes active deployments whose phase metadata moved ahead of their final status', () => {
    expect(
      buildCompletionSignalSummary([
        {
          id: 'dep-30',
          releaseId: 'rel-30',
          status: 'confirming',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            phase: 'confirmed',
            confirmationStartedAt: '2018-11-08T14:00:00.000Z',
          },
        },
      ] as any),
    ).toEqual({
      totalCompletions: 0,
      confirmedCompletions: 0,
      failedCompletions: 0,
      completionsWithoutTimestamp: 0,
      bySigner: [],
      byRelease: [],
    });
  });
});
