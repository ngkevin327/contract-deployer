import { buildDeploymentNoncePressure } from './deployment-nonce-pressure';

describe('buildDeploymentNoncePressure', () => {
  it('counts active nonce reservations and blocked ready deployments by network', () => {
    expect(
      buildDeploymentNoncePressure([
        {
          id: 'dep-1',
          status: 'ready',
          network: 'mainnet',
          metadata: {
            nonceLeaseId: 'lease-1',
          },
        },
        {
          id: 'dep-2',
          status: 'broadcasting',
          network: 'mainnet',
          metadata: {
            nonceLeaseId: 'lease-2',
          },
        },
        {
          id: 'dep-3',
          status: 'confirming',
          network: 'rinkeby',
          metadata: {
            nonceLeaseId: 'lease-3',
          },
        },
        {
          id: 'dep-4',
          status: 'pending',
          network: 'rinkeby',
          metadata: null,
        },
      ] as any),
    ).toEqual({
      activeReservations: 3,
      blockedReadyDeployments: 1,
      broadcastingDeployments: 1,
      confirmingDeployments: 1,
      byNetwork: [
        {
          network: 'mainnet',
          activeReservations: 2,
          blockedReadyDeployments: 1,
        },
        {
          network: 'rinkeby',
          activeReservations: 1,
          blockedReadyDeployments: 0,
        },
      ],
    });
  });

  it('ignores ready deployments that have not reserved a nonce yet', () => {
    expect(
      buildDeploymentNoncePressure([
        {
          id: 'dep-10',
          status: 'ready',
          network: 'mainnet',
          metadata: {},
        },
        {
          id: 'dep-11',
          status: 'ready',
          network: 'mainnet',
          metadata: {
            nonceLeaseId: 'lease-11',
          },
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        activeReservations: 1,
        blockedReadyDeployments: 1,
      }),
    );
  });

  it('returns empty network buckets when there are no reservations', () => {
    expect(
      buildDeploymentNoncePressure([
        {
          id: 'dep-20',
          status: 'pending',
          network: 'rinkeby',
          metadata: null,
        },
      ] as any),
    ).toEqual({
      activeReservations: 0,
      blockedReadyDeployments: 0,
      broadcastingDeployments: 0,
      confirmingDeployments: 0,
      byNetwork: [
        {
          network: 'rinkeby',
          activeReservations: 0,
          blockedReadyDeployments: 0,
        },
      ],
    });
  });
});
