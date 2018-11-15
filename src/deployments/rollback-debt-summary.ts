import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface RollbackDebtSummary {
  failedDeployments: number;
  deploymentsNeedingRollback: number;
  missingRollbackPlans: number;
  blockingRollbackSteps: number;
  byEnvironment: Array<{
    environment: string;
    failedDeployments: number;
    deploymentsNeedingRollback: number;
    missingRollbackPlans: number;
    blockingRollbackSteps: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    statuses: string[];
  }>;
}

export function buildRollbackDebtSummary(
  deployments: DeploymentRequestEntity[],
): RollbackDebtSummary {
  const failedDeployments = deployments.filter((deployment) => deployment.status === DeploymentStatus.Failed);
  const environmentState = failedDeployments.reduce<
    Record<
      string,
      {
        failedDeployments: number;
        deploymentsNeedingRollback: number;
        missingRollbackPlans: number;
        blockingRollbackSteps: number;
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.environment] || {
      failedDeployments: 0,
      deploymentsNeedingRollback: 0,
      missingRollbackPlans: 0,
      blockingRollbackSteps: 0,
    };

    current.failedDeployments += 1;

    if (needsRollback(deployment)) {
      current.deploymentsNeedingRollback += 1;
    }

    if (!hasRollbackPlan(deployment)) {
      current.missingRollbackPlans += 1;
    }

    current.blockingRollbackSteps += countRequiredSteps(deployment);
    memo[deployment.environment] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; statuses: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyRollbackBucket(deployment);
    const current = memo[bucket] || {
      deploymentCount: 0,
      statuses: {},
    };

    current.deploymentCount += 1;
    current.statuses[deployment.status] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    failedDeployments: failedDeployments.length,
    deploymentsNeedingRollback: failedDeployments.filter((deployment) => needsRollback(deployment)).length,
    missingRollbackPlans: failedDeployments.filter((deployment) => !hasRollbackPlan(deployment)).length,
    blockingRollbackSteps: failedDeployments.reduce(
      (sum, deployment) => sum + countRequiredSteps(deployment),
      0,
    ),
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => ({
        environment,
        failedDeployments: environmentState[environment].failedDeployments,
        deploymentsNeedingRollback: environmentState[environment].deploymentsNeedingRollback,
        missingRollbackPlans: environmentState[environment].missingRollbackPlans,
        blockingRollbackSteps: environmentState[environment].blockingRollbackSteps,
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        statuses: Object.keys(bucketState[bucket].statuses).sort(),
      })),
  };
}

function needsRollback(deployment: DeploymentRequestEntity): boolean {
  return Boolean(
    deployment.metadata
      && typeof deployment.metadata.rollbackRequiredSteps === 'number'
      && deployment.metadata.rollbackRequiredSteps > 0,
  );
}

function hasRollbackPlan(deployment: DeploymentRequestEntity): boolean {
  return Boolean(deployment.rollbackPlan && Object.keys(deployment.rollbackPlan).length > 0);
}

function countRequiredSteps(deployment: DeploymentRequestEntity): number {
  if (!deployment.metadata || typeof deployment.metadata.rollbackRequiredSteps !== 'number') {
    return 0;
  }

  return deployment.metadata.rollbackRequiredSteps;
}

function classifyRollbackBucket(deployment: DeploymentRequestEntity): string {
  if (deployment.status !== DeploymentStatus.Failed) {
    return 'not-failed';
  }

  if (!hasRollbackPlan(deployment)) {
    return 'missing-plan';
  }

  if (needsRollback(deployment)) {
    return 'action-required';
  }

  return 'covered';
}
