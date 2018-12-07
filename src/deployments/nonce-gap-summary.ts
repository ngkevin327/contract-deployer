import { findNonceGap } from './nonce-gap';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface NonceGapSummary {
  trackedWallets: number;
  walletsWithGaps: number;
  blockedReadyDeployments: number;
  largestGap: number;
  attentionWallets: number;
  duplicateNonceWallets: number;
  byWallet: Array<{
    walletAddress: string;
    deploymentCount: number;
    gapNonce: number | null;
    smallestNonce: number | null;
    largestNonce: number | null;
    blockedReadyDeployments: number;
    duplicateNonceCount: number;
    attentionLevel: string;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    wallets: string[];
  }>;
}

export function buildNonceGapSummary(
  deployments: DeploymentRequestEntity[],
): NonceGapSummary {
  const nonceDeployments = deployments.filter((deployment) => {
    return typeof readReservedNonce(deployment) === 'number' && readWalletAddress(deployment) !== null;
  });
  const walletState = nonceDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        nonces: number[];
        blockedReadyDeployments: number;
        duplicateNonceCount: number;
      }
    >
  >((memo, deployment) => {
    const walletAddress = readWalletAddress(deployment) as string;
    const current = memo[walletAddress] || {
      deploymentCount: 0,
      nonces: [],
      blockedReadyDeployments: 0,
      duplicateNonceCount: 0,
    };
    const nonce = readReservedNonce(deployment);

    current.deploymentCount += 1;

    if (typeof nonce === 'number') {
      if (current.nonces.includes(nonce)) {
        current.duplicateNonceCount += 1;
      }

      current.nonces.push(nonce);
    }

    if (deployment.status === DeploymentStatus.Ready) {
      current.blockedReadyDeployments += 1;
    }

    memo[walletAddress] = current;
    return memo;
  }, {});
  const bucketState = nonceDeployments.reduce<
    Record<string, { deploymentCount: number; wallets: Record<string, boolean> }>
  >((memo, deployment) => {
    const walletAddress = readWalletAddress(deployment) as string;
    const current = walletState[walletAddress];
    const bucket = classifyNonceBucket(current.nonces, deployment.status);
    const entry = memo[bucket] || {
      deploymentCount: 0,
      wallets: {},
    };

    entry.deploymentCount += 1;
    entry.wallets[walletAddress] = true;
    memo[bucket] = entry;
    return memo;
  }, {});
  const walletSummaries = Object.keys(walletState)
    .sort()
    .map((walletAddress) => {
      const state = walletState[walletAddress];
      const ordered = [...state.nonces].sort((left, right) => left - right);

      return {
        walletAddress,
        deploymentCount: state.deploymentCount,
        gapNonce: findNonceGap(ordered),
        smallestNonce: ordered.length ? ordered[0] : null,
        largestNonce: ordered.length ? ordered[ordered.length - 1] : null,
        blockedReadyDeployments: state.blockedReadyDeployments,
        duplicateNonceCount: state.duplicateNonceCount,
        attentionLevel: classifyWalletAttention({
          gapNonce: findNonceGap(ordered),
          blockedReadyDeployments: state.blockedReadyDeployments,
          deploymentCount: state.deploymentCount,
          duplicateNonceCount: state.duplicateNonceCount,
        }),
      };
    });

  return {
    trackedWallets: walletSummaries.length,
    walletsWithGaps: walletSummaries.filter((wallet) => wallet.gapNonce !== null).length,
    blockedReadyDeployments: walletSummaries.reduce(
      (sum, wallet) => sum + wallet.blockedReadyDeployments,
      0,
    ),
    largestGap: walletSummaries.reduce((largest, wallet) => {
      if (wallet.gapNonce === null || wallet.smallestNonce === null || wallet.largestNonce === null) {
        return largest;
      }

      return Math.max(largest, wallet.largestNonce - wallet.smallestNonce);
    }, 0),
    attentionWallets: walletSummaries.filter((wallet) => wallet.attentionLevel !== 'steady').length,
    duplicateNonceWallets: walletSummaries.filter((wallet) => wallet.duplicateNonceCount > 0).length,
    byWallet: walletSummaries,
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        wallets: Object.keys(bucketState[bucket].wallets).sort(),
      })),
  };
}

function readReservedNonce(deployment: DeploymentRequestEntity): number | null {
  if (!deployment.metadata || typeof deployment.metadata.reservedNonce !== 'number') {
    return null;
  }

  return deployment.metadata.reservedNonce as number;
}

function readWalletAddress(deployment: DeploymentRequestEntity): string | null {
  if (!deployment.metadata || typeof deployment.metadata.walletAddress !== 'string') {
    return null;
  }

  return deployment.metadata.walletAddress as string;
}

function classifyNonceBucket(nonces: number[], status: DeploymentStatus): string {
  if (findNonceGap(nonces) !== null) {
    return 'gap-detected';
  }

  if (status === DeploymentStatus.Ready) {
    return 'ready-no-gap';
  }

  return 'contiguous';
}

function classifyWalletAttention(state: {
  gapNonce: number | null;
  blockedReadyDeployments: number;
  deploymentCount: number;
  duplicateNonceCount: number;
}): string {
  if (
    (state.gapNonce !== null && state.blockedReadyDeployments > 0)
    || state.duplicateNonceCount > 0
  ) {
    return 'critical';
  }

  if (state.gapNonce !== null || state.blockedReadyDeployments >= 2) {
    return 'watch';
  }

  return 'steady';
}
