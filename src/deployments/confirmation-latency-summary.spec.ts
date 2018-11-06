import { buildConfirmationLatencySummary } from './confirmation-latency-summary';

describe('buildConfirmationLatencySummary', () => {
  it('summarizes confirmation latency across networks', () => {
    expect(
      buildConfirmationLatencySummary([
        {
          id: 'dep-1',
          environment: 'production',
          network: 'mainnet',
          status: 'succeeded',
          metadata: {
            confirmationStartedAt: '2018-11-06T10:00:00.000Z',
            confirmedAt: '2018-11-06T10:04:00.000Z',
            phase: 'confirmed',
          },
        },
        {
          id: 'dep-2',
          environment: 'staging',
          network: 'rinkeby',
          status: 'succeeded',
          metadata: {
            confirmationStartedAt: '2018-11-06T09:30:00.000Z',
            confirmedAt: '2018-11-06T09:48:00.000Z',
            phase: 'confirmed',
          },
        },
        {
          id: 'dep-3',
          environment: 'staging',
          network: 'rinkeby',
          status: 'confirming',
          metadata: {
            confirmationStartedAt: '2018-11-06T10:10:00.000Z',
            phase: 'confirming',
          },
        },
      ] as any),
    ).toEqual({
      totalConfirmedDeployments: 2,
      inFlightConfirmations: 1,
      averageConfirmationMinutes: 11,
      delayedConfirmations: 1,
      byNetwork: [
        {
          network: 'mainnet',
          deploymentCount: 1,
          averageConfirmationMinutes: 4,
          delayedConfirmations: 0,
          inFlightConfirmations: 0,
        },
        {
          network: 'rinkeby',
          deploymentCount: 1,
          averageConfirmationMinutes: 18,
          delayedConfirmations: 1,
          inFlightConfirmations: 0,
        },
      ],
      buckets: [
        {
          bucket: 'delayed',
          deploymentCount: 1,
          environments: ['staging'],
          phases: ['confirmed'],
        },
        {
          bucket: 'fast',
          deploymentCount: 1,
          environments: ['production'],
          phases: ['confirmed'],
        },
        {
          bucket: 'in-flight',
          deploymentCount: 1,
          environments: ['staging'],
          phases: ['confirming'],
        },
      ],
    });
  });

  it('treats missing confirmation timestamps as unknown', () => {
    expect(
      buildConfirmationLatencySummary([
        {
          id: 'dep-10',
          environment: 'production',
          network: 'mainnet',
          status: 'succeeded',
          metadata: {
            phase: 'confirmed',
          },
        },
      ] as any),
    ).toEqual({
      totalConfirmedDeployments: 0,
      inFlightConfirmations: 0,
      averageConfirmationMinutes: 0,
      delayedConfirmations: 0,
      byNetwork: [],
      buckets: [
        {
          bucket: 'unknown',
          deploymentCount: 1,
          environments: ['production'],
          phases: ['confirmed'],
        },
      ],
    });
  });

  it('returns empty aggregates when no deployments are provided', () => {
    expect(buildConfirmationLatencySummary([] as any)).toEqual({
      totalConfirmedDeployments: 0,
      inFlightConfirmations: 0,
      averageConfirmationMinutes: 0,
      delayedConfirmations: 0,
      byNetwork: [],
      buckets: [],
    });
  });
});
