import { NonceLeaseSummary } from './nonce-lease-summary';

export interface NonceReservationWindow {
  walletAddress: string;
  network: string;
  activeLeaseCount: number;
  nextExpectedNonce: number;
  oldestActiveNonce: number | null;
  newestActiveNonce: number | null;
  soonestExpiryAt: Date | null;
}

export function buildNonceReservationWindow(
  walletAddress: string,
  network: string,
  leases: NonceLeaseSummary[],
): NonceReservationWindow {
  const active = leases.filter((lease) => !lease.released);
  const nonces = active.map((lease) => lease.nonce);
  const expiryTimes = active.map((lease) => lease.expiresAt.getTime());

  return {
    walletAddress,
    network,
    activeLeaseCount: active.length,
    nextExpectedNonce: nonces.length ? Math.max(...nonces) + 1 : 0,
    oldestActiveNonce: nonces.length ? Math.min(...nonces) : null,
    newestActiveNonce: nonces.length ? Math.max(...nonces) : null,
    soonestExpiryAt: expiryTimes.length ? new Date(Math.min(...expiryTimes)) : null,
  };
}
