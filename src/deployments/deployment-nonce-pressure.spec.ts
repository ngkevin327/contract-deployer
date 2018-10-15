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
      idleReservations: 1,
      contendedNetworks: ['mainnet'],
      networksWithIdleReservations: ['mainnet'],
      byNetwork: [
        {
          network: 'mainnet',
          activeReservations: 2,
          blockedReadyDeployments: 1,
          idleReservations: 1,
        },
        {
          network: 'rinkeby',
          activeReservations: 1,
          blockedReadyDeployments: 0,
          idleReservations: 0,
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
        idleReservations: 1,
        contendedNetworks: [],
        networksWithIdleReservations: ['mainnet'],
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
      idleReservations: 0,
      contendedNetworks: [],
      networksWithIdleReservations: [],
      byNetwork: [
        {
          network: 'rinkeby',
          activeReservations: 0,
          blockedReadyDeployments: 0,
          idleReservations: 0,
        },
      ],
    });
  });

  it('does not count broadcasting reservations as idle', () => {
    expect(
      buildDeploymentNoncePressure([
        {
          id: 'dep-30',
          status: 'broadcasting',
          network: 'mainnet',
          metadata: {
            nonceLeaseId: 'lease-30',
          },
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        activeReservations: 1,
        idleReservations: 0,
        contendedNetworks: [],
        networksWithIdleReservations: [],
      }),
    );
  });

  it('leaves the contention list empty when each network has a single reservation', () => {
    expect(
      buildDeploymentNoncePressure([
        {
          id: 'dep-40',
          status: 'ready',
          network: 'mainnet',
          metadata: {
            nonceLeaseId: 'lease-40',
          },
        },
        {
          id: 'dep-41',
          status: 'confirming',
          network: 'rinkeby',
          metadata: {
            nonceLeaseId: 'lease-41',
          },
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        contendedNetworks: [],
        networksWithIdleReservations: ['mainnet'],
      }),
    );
  });

  it('tracks idle-reservation networks separately from contention', () => {
    expect(
      buildDeploymentNoncePressure([
        {
          id: 'dep-50',
          status: 'ready',
          network: 'mainnet',
          metadata: {
            nonceLeaseId: 'lease-50',
          },
        },
        {
          id: 'dep-51',
          status: 'broadcasting',
          network: 'mainnet',
          metadata: {
            nonceLeaseId: 'lease-51',
          },
        },
      ] as any),
    ).toEqual(
      expect.objectContaining({
        contendedNetworks: ['mainnet'],
        networksWithIdleReservations: ['mainnet'],
      }),
    );
  });
});
