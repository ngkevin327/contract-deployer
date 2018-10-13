import { readMetadataString } from './deployment-metadata';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface DeploymentNoncePressure {
  activeReservations: number;
  blockedReadyDeployments: number;
  broadcastingDeployments: number;
  confirmingDeployments: number;
  byNetwork: Array<{
    network: string;
    activeReservations: number;
    blockedReadyDeployments: number;
  }>;
}

export function buildDeploymentNoncePressure(
  deployments: DeploymentRequestEntity[],
): DeploymentNoncePressure {
  const activeReservations = deployments.filter(hasNonceReservation).length;
  const networkBuckets = deployments.reduce<
    Record<string, { activeReservations: number; blockedReadyDeployments: number }>
  >((memo, deployment) => {
    const network = deployment.network;
    const current = memo[network] || {
      activeReservations: 0,
      blockedReadyDeployments: 0,
    };

    if (hasNonceReservation(deployment)) {
      current.activeReservations += 1;
    }

    if (deployment.status === DeploymentStatus.Ready && hasNonceReservation(deployment)) {
      current.blockedReadyDeployments += 1;
    }

    memo[network] = current;
    return memo;
  }, {});

  return {
    activeReservations,
    blockedReadyDeployments: deployments.filter(
      (deployment) => deployment.status === DeploymentStatus.Ready && hasNonceReservation(deployment),
    ).length,
    broadcastingDeployments: deployments.filter(
      (deployment) => deployment.status === DeploymentStatus.Broadcasting,
    ).length,
    confirmingDeployments: deployments.filter(
      (deployment) => deployment.status === DeploymentStatus.Confirming,
    ).length,
    byNetwork: Object.keys(networkBuckets)
      .sort()
      .map((network) => ({
        network,
        ...networkBuckets[network],
      })),
  };
}

function hasNonceReservation(deployment: DeploymentRequestEntity): boolean {
  return Boolean(readMetadataString(deployment, 'nonceLeaseId'));
}
