import { DeploymentRequestEntity } from './deployment-request.entity';

export interface ReleaseCollisionSummary {
  duplicateReleaseIds: number;
  duplicateContractTargets: number;
  affectedDeployments: number;
  byReleaseId: Array<{
    releaseId: string;
    deploymentCount: number;
    environments: string[];
  }>;
  byContractTarget: Array<{
    contractTarget: string;
    deploymentCount: number;
    releaseIds: string[];
  }>;
}

export function buildReleaseCollisionSummary(
  deployments: DeploymentRequestEntity[],
): ReleaseCollisionSummary {
  const releaseState = deployments.reduce<
    Record<string, { deploymentCount: number; environments: Record<string, boolean> }>
  >((memo, deployment) => {
    const current = memo[deployment.releaseId] || {
      deploymentCount: 0,
      environments: {},
    };

    current.deploymentCount += 1;
    current.environments[deployment.environment] = true;
    memo[deployment.releaseId] = current;
    return memo;
  }, {});
  const targetState = deployments.reduce<
    Record<string, { deploymentCount: number; releaseIds: Record<string, boolean> }>
  >((memo, deployment) => {
    const contractTarget = `${deployment.contractName}:${deployment.environment}:${deployment.network}`;
    const current = memo[contractTarget] || {
      deploymentCount: 0,
      releaseIds: {},
    };

    current.deploymentCount += 1;
    current.releaseIds[deployment.releaseId] = true;
    memo[contractTarget] = current;
    return memo;
  }, {});

  return {
    duplicateReleaseIds: Object.keys(releaseState).filter((releaseId) => releaseState[releaseId].deploymentCount > 1).length,
    duplicateContractTargets: Object.keys(targetState).filter((target) => targetState[target].deploymentCount > 1).length,
    affectedDeployments: deployments.filter((deployment) => {
      const contractTarget = `${deployment.contractName}:${deployment.environment}:${deployment.network}`;
      return releaseState[deployment.releaseId].deploymentCount > 1 || targetState[contractTarget].deploymentCount > 1;
    }).length,
    byReleaseId: Object.keys(releaseState)
      .filter((releaseId) => releaseState[releaseId].deploymentCount > 1)
      .sort()
      .map((releaseId) => ({
        releaseId,
        deploymentCount: releaseState[releaseId].deploymentCount,
        environments: Object.keys(releaseState[releaseId].environments).sort(),
      })),
    byContractTarget: Object.keys(targetState)
      .filter((target) => targetState[target].deploymentCount > 1)
      .sort()
      .map((contractTarget) => ({
        contractTarget,
        deploymentCount: targetState[contractTarget].deploymentCount,
        releaseIds: Object.keys(targetState[contractTarget].releaseIds).sort(),
      })),
  };
}
