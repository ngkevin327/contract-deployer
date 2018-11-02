import { summarizeRollbackPlan } from './rollback-plan-summary';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface RollbackReadinessSummary {
  deploymentsWithRollbackPlan: number;
  activeRollbackRisk: number;
  plansRequiringChainFinalityWait: number;
  plansMissingSignerCleanup: number;
  averageRequiredSteps: number;
  byEnvironment: Array<{
    environment: string;
    deploymentCount: number;
    activeRollbackRisk: number;
    averageRequiredSteps: number;
    plansRequiringChainFinalityWait: number;
  }>;
  readinessBands: Array<{
    band: string;
    deploymentCount: number;
    releases: string[];
  }>;
}

export function buildRollbackReadinessSummary(
  deployments: DeploymentRequestEntity[],
): RollbackReadinessSummary {
  const rollbackDeployments = deployments.filter(
    (deployment) => Array.isArray(deployment.rollbackPlan) && deployment.rollbackPlan.length > 0,
  );
  const environmentState = rollbackDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        activeRollbackRisk: number;
        plansRequiringChainFinalityWait: number;
        requiredSteps: number[];
      }
    >
  >((memo, deployment) => {
    const summary = summarizeRollbackPlan(deployment.rollbackPlan as any);
    const current = memo[deployment.environment] || {
      deploymentCount: 0,
      activeRollbackRisk: 0,
      plansRequiringChainFinalityWait: 0,
      requiredSteps: [],
    };

    current.deploymentCount += 1;
    current.requiredSteps.push(summary.requiredSteps);

    if (isActiveRollbackRisk(deployment)) {
      current.activeRollbackRisk += 1;
    }

    if (summary.hasChainFinalityWait) {
      current.plansRequiringChainFinalityWait += 1;
    }

    memo[deployment.environment] = current;
    return memo;
  }, {});
  const readinessBands = rollbackDeployments.reduce<
    Record<string, { deploymentCount: number; releases: Record<string, boolean> }>
  >((memo, deployment) => {
    const summary = summarizeRollbackPlan(deployment.rollbackPlan as any);
    const band = classifyReadinessBand(summary.requiredSteps, summary.hasSignerCleanup);
    const current = memo[band] || {
      deploymentCount: 0,
      releases: {},
    };

    current.deploymentCount += 1;
    current.releases[deployment.releaseId] = true;
    memo[band] = current;
    return memo;
  }, {});

  return {
    deploymentsWithRollbackPlan: rollbackDeployments.length,
    activeRollbackRisk: rollbackDeployments.filter((deployment) => isActiveRollbackRisk(deployment)).length,
    plansRequiringChainFinalityWait: rollbackDeployments.filter((deployment) =>
      summarizeRollbackPlan(deployment.rollbackPlan as any).hasChainFinalityWait,
    ).length,
    plansMissingSignerCleanup: rollbackDeployments.filter((deployment) =>
      !summarizeRollbackPlan(deployment.rollbackPlan as any).hasSignerCleanup,
    ).length,
    averageRequiredSteps: average(
      rollbackDeployments.map((deployment) =>
        summarizeRollbackPlan(deployment.rollbackPlan as any).requiredSteps,
      ),
    ),
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => ({
        environment,
        deploymentCount: environmentState[environment].deploymentCount,
        activeRollbackRisk: environmentState[environment].activeRollbackRisk,
        averageRequiredSteps: average(environmentState[environment].requiredSteps),
        plansRequiringChainFinalityWait: environmentState[environment].plansRequiringChainFinalityWait,
      })),
    readinessBands: Object.keys(readinessBands)
      .sort()
      .map((band) => ({
        band,
        deploymentCount: readinessBands[band].deploymentCount,
        releases: Object.keys(readinessBands[band].releases).sort(),
      })),
  };
}

function isActiveRollbackRisk(deployment: DeploymentRequestEntity): boolean {
  return [
    DeploymentStatus.Broadcasting,
    DeploymentStatus.Confirming,
    DeploymentStatus.RollingBack,
    DeploymentStatus.Failed,
  ].includes(deployment.status);
}

function classifyReadinessBand(requiredSteps: number, hasSignerCleanup: boolean): string {
  if (requiredSteps <= 2 && hasSignerCleanup) {
    return 'light';
  }

  if (requiredSteps <= 4) {
    return hasSignerCleanup ? 'managed' : 'watch';
  }

  return 'heavy';
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}
