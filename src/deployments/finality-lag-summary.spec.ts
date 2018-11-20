import { buildFinalityLagSummary } from './finality-lag-summary';

describe('buildFinalityLagSummary', () => {
  const now = new Date('2018-11-20T18:00:00.000Z');

  it('summarizes confirmation lag by network', () => {
    expect(
      buildFinalityLagSummary(
        [
          {
            id: 'dep-1',
            network: 'mainnet',
            status: 'confirming',
            metadata: {
              confirmationStartedAt: '2018-11-20T17:50:00.000Z',
              phase: 'confirming',
            },
          },
          {
            id: 'dep-2',
            network: 'mainnet',
            status: 'confirming',
            metadata: {
              confirmationStartedAt: '2018-11-20T17:40:00.000Z',
              phase: 'confirming',
            },
          },
          {
            id: 'dep-3',
            network: 'rinkeby',
            status: 'confirming',
            metadata: {
              confirmationStartedAt: '2018-11-20T17:30:00.000Z',
              phase: 'broadcasted',
            },
          },
        ] as any,
        now,
      ),
    ).toEqual({
      confirmingDeployments: 3,
      laggingConfirmations: 2,
      averageConfirmationMinutes: 20,
      stalePhaseRows: 1,
      unknownConfirmationStarts: 0,
      byNetwork: [
        {
          network: 'mainnet',
          deploymentCount: 2,
          laggingConfirmations: 1,
          averageConfirmationMinutes: 15,
          unknownConfirmationStarts: 0,
        },
        {
          network: 'rinkeby',
          deploymentCount: 1,
          laggingConfirmations: 1,
          averageConfirmationMinutes: 30,
          unknownConfirmationStarts: 0,
        },
      ],
      buckets: [
        {
          bucket: 'lagging',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
        {
          bucket: 'phase-drift',
          deploymentCount: 1,
          networks: ['rinkeby'],
        },
        {
          bucket: 'steady',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
      ],
    });
  });

  it('marks unrelated rows outside confirmation', () => {
    expect(
      buildFinalityLagSummary(
        [
          {
            id: 'dep-10',
            network: 'goerli',
            status: 'ready',
            metadata: {},
          },
        ] as any,
        now,
      ),
    ).toEqual({
      confirmingDeployments: 0,
      laggingConfirmations: 0,
      averageConfirmationMinutes: 0,
      stalePhaseRows: 0,
      unknownConfirmationStarts: 0,
      byNetwork: [],
      buckets: [
        {
          bucket: 'outside-confirmation',
          deploymentCount: 1,
          networks: ['goerli'],
        },
      ],
    });
  });

  it('tracks confirming rows that never persisted a confirmation start time', () => {
    expect(
      buildFinalityLagSummary(
        [
          {
            id: 'dep-20',
            network: 'mainnet',
            status: 'confirming',
            metadata: {
              phase: 'confirming',
            },
          },
          {
            id: 'dep-21',
            network: 'mainnet',
            status: 'confirming',
            metadata: {
              confirmationStartedAt: '2018-11-20T17:56:00.000Z',
              phase: 'confirming',
            },
          },
        ] as any,
        now,
      ),
    ).toEqual({
      confirmingDeployments: 2,
      laggingConfirmations: 0,
      averageConfirmationMinutes: 4,
      stalePhaseRows: 0,
      unknownConfirmationStarts: 1,
      byNetwork: [
        {
          network: 'mainnet',
          deploymentCount: 2,
          laggingConfirmations: 0,
          averageConfirmationMinutes: 4,
          unknownConfirmationStarts: 1,
        },
      ],
      buckets: [
        {
          bucket: 'steady',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
        {
          bucket: 'unknown',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
      ],
    });
  });

  it('treats future confirmation timestamps as zero-minute lag instead of negative time', () => {
    expect(
      buildFinalityLagSummary(
        [
          {
            id: 'dep-30',
            network: 'mainnet',
            status: 'confirming',
            metadata: {
              confirmationStartedAt: '2018-11-20T18:05:00.000Z',
              phase: 'confirming',
            },
          },
        ] as any,
        now,
      ),
    ).toEqual({
      confirmingDeployments: 1,
      laggingConfirmations: 0,
      averageConfirmationMinutes: 0,
      stalePhaseRows: 0,
      unknownConfirmationStarts: 0,
      byNetwork: [
        {
          network: 'mainnet',
          deploymentCount: 1,
          laggingConfirmations: 0,
          averageConfirmationMinutes: 0,
          unknownConfirmationStarts: 0,
        },
      ],
      buckets: [
        {
          bucket: 'fresh',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
      ],
    });
  });
});
