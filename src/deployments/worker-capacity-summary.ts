import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface WorkerCapacitySummary {
  pendingDeployments: number;
  readyForWorker: number;
  waitingForApproval: number;
  activeRetries: number;
  productionReadyForWorker: number;
  byEnvironment: Array<{
    environment: string;
    pendingDeployments: number;
    readyForWorker: number;
    waitingForApproval: number;
    activeRetries: number;
    attentionLevel: string;
  }>;
  byNetwork: Array<{
    network: string;
    pendingDeployments: number;
    readyForWorker: number;
    waitingForApproval: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    environments: string[];
  }>;
}

export function buildWorkerCapacitySummary(
  deployments: DeploymentRequestEntity[],
): WorkerCapacitySummary {
  const pendingDeployments = deployments.filter((deployment) => deployment.status === DeploymentStatus.Pending);
  const environmentState = pendingDeployments.reduce<
    Record<
      string,
      { pendingDeployments: number; readyForWorker: number; waitingForApproval: number; activeRetries: number }
    >
  >((memo, deployment) => {
    const environment = deployment.environment || 'unknown';
    const current = memo[environment] || {
      pendingDeployments: 0,
      readyForWorker: 0,
      waitingForApproval: 0,
      activeRetries: 0,
    };

    current.pendingDeployments += 1;

    if (readApprovalStatus(deployment) === 'pending') {
      current.waitingForApproval += 1;
    } else {
      current.readyForWorker += 1;
    }

    if (deployment.attemptCount > 0) {
      current.activeRetries += 1;
    }

    memo[environment] = current;
    return memo;
  }, {});
  const networkState = pendingDeployments.reduce<
    Record<string, { pendingDeployments: number; readyForWorker: number; waitingForApproval: number }>
  >((memo, deployment) => {
    const network = deployment.network || 'unknown';
    const current = memo[network] || {
      pendingDeployments: 0,
      readyForWorker: 0,
      waitingForApproval: 0,
    };

    current.pendingDeployments += 1;

    if (readApprovalStatus(deployment) === 'pending') {
      current.waitingForApproval += 1;
    } else {
      current.readyForWorker += 1;
    }

    memo[network] = current;
    return memo;
  }, {});
  const environments = Object.keys(environmentState)
    .sort()
    .map((environment) => ({
      environment,
      pendingDeployments: environmentState[environment].pendingDeployments,
      readyForWorker: environmentState[environment].readyForWorker,
      waitingForApproval: environmentState[environment].waitingForApproval,
      activeRetries: environmentState[environment].activeRetries,
      attentionLevel: classifyAttentionLevel(
        environmentState[environment].readyForWorker,
        environmentState[environment].waitingForApproval,
      ),
    }));
  const bucketState = environments.reduce<
    Record<string, { deploymentCount: number; environments: Record<string, boolean> }>
  >((memo, environment) => {
    const current = memo[environment.attentionLevel] || {
      deploymentCount: 0,
      environments: {},
    };

    current.deploymentCount += environment.pendingDeployments;
    current.environments[environment.environment] = true;
    memo[environment.attentionLevel] = current;
    return memo;
  }, {});

  return {
    pendingDeployments: pendingDeployments.length,
    readyForWorker: pendingDeployments.filter((deployment) => readApprovalStatus(deployment) !== 'pending').length,
    waitingForApproval: pendingDeployments.filter((deployment) => readApprovalStatus(deployment) === 'pending').length,
    activeRetries: pendingDeployments.filter((deployment) => deployment.attemptCount > 0).length,
    productionReadyForWorker: pendingDeployments.filter(
      (deployment) =>
        deployment.environment === 'production' &&
        readApprovalStatus(deployment) !== 'pending',
    ).length,
    byEnvironment: environments,
    byNetwork: Object.keys(networkState)
      .sort()
      .map((network) => ({
        network,
        pendingDeployments: networkState[network].pendingDeployments,
        readyForWorker: networkState[network].readyForWorker,
        waitingForApproval: networkState[network].waitingForApproval,
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        environments: Object.keys(bucketState[bucket].environments).sort(),
      })),
  };
}

function classifyAttentionLevel(readyForWorker: number, waitingForApproval: number): string {
  if (readyForWorker > waitingForApproval) {
    return 'drainable';
  }

  if (waitingForApproval > 0) {
    return 'approval-bound';
  }

  return 'idle';
}

function readApprovalStatus(deployment: DeploymentRequestEntity): string | null {
  if (!deployment.metadata || typeof deployment.metadata.approvalStatus !== 'string') {
    return null;
  }

  return deployment.metadata.approvalStatus as string;
}
