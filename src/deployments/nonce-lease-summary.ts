import { NonceLeaseEntity } from './nonce-lease.entity';

export interface NonceLeaseSummary {
  id: string;
  deploymentId: string;
  network: string;
  walletAddress: string;
  nonce: number;
  expiresAt: Date;
  released: boolean;
  ageSeconds: number | null;
  expiresInSeconds: number | null;
}

export function toNonceLeaseSummary(
  lease: NonceLeaseEntity,
  now = new Date(),
): NonceLeaseSummary {
  const ageSeconds = lease.createdAt
    ? Math.max(0, Math.round((now.getTime() - lease.createdAt.getTime()) / 1000))
    : null;
  const expiresInSeconds = lease.expiresAt
    ? Math.round((lease.expiresAt.getTime() - now.getTime()) / 1000)
    : null;

  return {
    id: lease.id,
    deploymentId: lease.deploymentId,
    network: lease.network,
    walletAddress: lease.walletAddress,
    nonce: lease.nonce,
    expiresAt: lease.expiresAt,
    released: lease.released,
    ageSeconds,
    expiresInSeconds,
  };
}
