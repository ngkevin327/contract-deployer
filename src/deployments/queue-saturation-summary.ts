import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface QueueSaturationSummary {
  activeDeployments: number;
  pendingDeployments: number;
  readyDeployments: number;
  broadcastingDeployments: number;
  validatingDeployments: number;
  confirmingDeployments: number;
  overloadedEnvironments: number;
  watchEnvironments: number;
  byEnvironment: Array<{
    environment: string;
    activeDeployments: number;
    pendingDeployments: number;
    readyDeployments: number;
    broadcastingDeployments: number;
    validatingDeployments: number;
    confirmingDeployments: number;
    utilization: number;
    saturation: string;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    environments: string[];
  }>;
}

export function buildQueueSaturationSummary(
  deployments: DeploymentRequestEntity[],
): QueueSaturationSummary {
  const activeDeployments = deployments.filter((deployment) => isActive(deployment));
  const environmentState = activeDeployments.reduce<
    Record<
      string,
      {
        activeDeployments: number;
        pendingDeployments: number;
        readyDeployments: number;
        broadcastingDeployments: number;
        validatingDeployments: number;
        confirmingDeployments: number;
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.environment] || {
      activeDeployments: 0,
      pendingDeployments: 0,
      readyDeployments: 0,
      broadcastingDeployments: 0,
      validatingDeployments: 0,
      confirmingDeployments: 0,
    };

    current.activeDeployments += 1;

    if (deployment.status === DeploymentStatus.Pending) {
      current.pendingDeployments += 1;
    }

    if (deployment.status === DeploymentStatus.Ready) {
      current.readyDeployments += 1;
    }

    if (deployment.status === DeploymentStatus.Broadcasting) {
      current.broadcastingDeployments += 1;
    }

    if (deployment.status === DeploymentStatus.Validating) {
      current.validatingDeployments += 1;
    }

    if (deployment.status === DeploymentStatus.Confirming) {
      current.confirmingDeployments += 1;
    }

    memo[deployment.environment] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; environments: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyQueueBucket(deployment);
    const current = memo[bucket] || {
      deploymentCount: 0,
      environments: {},
    };

    current.deploymentCount += 1;
    current.environments[deployment.environment] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    activeDeployments: activeDeployments.length,
    pendingDeployments: activeDeployments.filter((deployment) => deployment.status === DeploymentStatus.Pending).length,
    readyDeployments: activeDeployments.filter((deployment) => deployment.status === DeploymentStatus.Ready).length,
    broadcastingDeployments: activeDeployments.filter((deployment) => deployment.status === DeploymentStatus.Broadcasting).length,
    validatingDeployments: activeDeployments.filter((deployment) => deployment.status === DeploymentStatus.Validating).length,
    confirmingDeployments: activeDeployments.filter((deployment) => deployment.status === DeploymentStatus.Confirming).length,
    overloadedEnvironments: Object.keys(environmentState).filter((environment) => {
      return classifyEnvironmentSaturation(environmentState[environment]) === 'overloaded';
    }).length,
    watchEnvironments: Object.keys(environmentState).filter((environment) => {
      return classifyEnvironmentSaturation(environmentState[environment]) === 'watch';
    }).length,
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => {
        const state = environmentState[environment];
        return {
          environment,
          activeDeployments: state.activeDeployments,
          pendingDeployments: state.pendingDeployments,
          readyDeployments: state.readyDeployments,
          broadcastingDeployments: state.broadcastingDeployments,
          validatingDeployments: state.validatingDeployments,
          confirmingDeployments: state.confirmingDeployments,
          utilization: calculateUtilization(state),
          saturation: classifyEnvironmentSaturation(state),
        };
      }),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        environments: Object.keys(bucketState[bucket].environments).sort(),
      })),
  };
}

function isActive(deployment: DeploymentRequestEntity): boolean {
  return [
    DeploymentStatus.Pending,
    DeploymentStatus.Validating,
    DeploymentStatus.Ready,
    DeploymentStatus.Broadcasting,
    DeploymentStatus.Confirming,
  ].includes(deployment.status);
}

function classifyQueueBucket(deployment: DeploymentRequestEntity): string {
  if (!isActive(deployment)) {
    return 'inactive';
  }

  if (deployment.status === DeploymentStatus.Pending) {
    return 'pending';
  }

  if (deployment.status === DeploymentStatus.Ready) {
    return 'queueing';
  }

  if (deployment.status === DeploymentStatus.Broadcasting) {
    return 'broadcasting';
  }

  if (deployment.status === DeploymentStatus.Validating) {
    return 'validating';
  }

  return 'executing';
}

function calculateUtilization(state: {
  activeDeployments: number;
  pendingDeployments: number;
  readyDeployments: number;
  broadcastingDeployments: number;
  validatingDeployments: number;
  confirmingDeployments: number;
}): number {
  if (state.activeDeployments === 0) {
    return 0;
  }

  return Math.round(((state.readyDeployments + state.broadcastingDeployments) / state.activeDeployments) * 100);
}

function classifyEnvironmentSaturation(state: {
  activeDeployments: number;
  pendingDeployments: number;
  readyDeployments: number;
  broadcastingDeployments: number;
  validatingDeployments: number;
  confirmingDeployments: number;
}): string {
  const utilization = calculateUtilization(state);

  if (utilization >= 70 || state.pendingDeployments >= 3) {
    return 'overloaded';
  }

  if (state.confirmingDeployments >= 2) {
    return 'watch';
  }

  if (utilization >= 40 || state.validatingDeployments >= 2) {
    return 'busy';
  }

  return 'steady';
}
