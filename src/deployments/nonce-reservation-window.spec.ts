import { buildNonceReservationWindow } from './nonce-reservation-window';

describe('buildNonceReservationWindow', () => {
  it('summarizes active nonce reservations for a wallet', () => {
    const window = buildNonceReservationWindow(
      '0xabc',
      'rinkeby',
      [
        {
          nonce: 8,
          released: false,
          expiresAt: new Date('2018-09-27T09:10:00-05:00'),
        },
        {
          nonce: 9,
          released: false,
          expiresAt: new Date('2018-09-27T09:12:00-05:00'),
        },
        {
          nonce: 6,
          released: true,
          expiresAt: new Date('2018-09-27T09:05:00-05:00'),
        },
      ] as any,
    );

    expect(window).toEqual({
      walletAddress: '0xabc',
      network: 'rinkeby',
      activeLeaseCount: 2,
      nextExpectedNonce: 10,
      oldestActiveNonce: 8,
      newestActiveNonce: 9,
      soonestExpiryAt: new Date('2018-09-27T14:10:00.000Z'),
    });
  });

  it('returns an empty window when no active leases remain', () => {
    const window = buildNonceReservationWindow(
      '0xdef',
      'mainnet',
      [
        {
          nonce: 4,
          released: true,
          expiresAt: new Date('2018-09-27T09:15:00-05:00'),
        },
      ] as any,
    );

    expect(window).toEqual({
      walletAddress: '0xdef',
      network: 'mainnet',
      activeLeaseCount: 0,
      nextExpectedNonce: 0,
      oldestActiveNonce: null,
      newestActiveNonce: null,
      soonestExpiryAt: null,
    });
  });
});
