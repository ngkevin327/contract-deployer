import { DeploymentRequestEntity } from './deployment-request.entity';

export interface ApprovalOverrideSummary {
  approvedDeployments: number;
  overrideApprovals: number;
  missingOverrideReasons: number;
  productionOverrides: number;
  attentionEnvironments: number;
  byApprover: Array<{
    approvedBy: string;
    deploymentCount: number;
    overrideApprovals: number;
    missingOverrideReasons: number;
    environments: string[];
    attentionLevel: string;
  }>;
  byEnvironment: Array<{
    environment: string;
    approvedDeployments: number;
    overrideApprovals: number;
    missingOverrideReasons: number;
    attentionLevel: string;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    approvers: string[];
  }>;
}

export function buildApprovalOverrideSummary(
  deployments: DeploymentRequestEntity[],
): ApprovalOverrideSummary {
  const approvedDeployments = deployments.filter((deployment) => readApprovalStatus(deployment) === 'approved');
  const approverState = approvedDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        overrideApprovals: number;
        missingOverrideReasons: number;
        environments: Record<string, boolean>;
      }
    >
  >((memo, deployment) => {
    const approvedBy = deployment.approvedBy || 'unknown';
    const current = memo[approvedBy] || {
      deploymentCount: 0,
      overrideApprovals: 0,
      missingOverrideReasons: 0,
      environments: {},
    };
    const overrideApproval = readMetadataBoolean(deployment, 'approvedWithOverride');

    current.deploymentCount += 1;
    current.environments[deployment.environment || 'unknown'] = true;

    if (overrideApproval) {
      current.overrideApprovals += 1;

      if (!deployment.approvalOverrideReason) {
        current.missingOverrideReasons += 1;
      }
    }

    memo[approvedBy] = current;
    return memo;
  }, {});
  const environmentState = approvedDeployments.reduce<
    Record<string, { approvedDeployments: number; overrideApprovals: number; missingOverrideReasons: number }>
  >((memo, deployment) => {
    const environment = deployment.environment || 'unknown';
    const current = memo[environment] || {
      approvedDeployments: 0,
      overrideApprovals: 0,
      missingOverrideReasons: 0,
    };

    current.approvedDeployments += 1;

    if (readMetadataBoolean(deployment, 'approvedWithOverride')) {
      current.overrideApprovals += 1;

      if (!deployment.approvalOverrideReason) {
        current.missingOverrideReasons += 1;
      }
    }

    memo[environment] = current;
    return memo;
  }, {});
  const approvers = Object.keys(approverState)
    .sort()
    .map((approvedBy) => {
      const state = approverState[approvedBy];

      return {
        approvedBy,
        deploymentCount: state.deploymentCount,
        overrideApprovals: state.overrideApprovals,
        missingOverrideReasons: state.missingOverrideReasons,
        environments: Object.keys(state.environments).sort(),
        attentionLevel: classifyAttentionLevel(
          state.overrideApprovals,
          state.missingOverrideReasons,
        ),
      };
    });
  const environmentRows = Object.keys(environmentState)
    .sort()
    .map((environment) => ({
      environment,
      approvedDeployments: environmentState[environment].approvedDeployments,
      overrideApprovals: environmentState[environment].overrideApprovals,
      missingOverrideReasons: environmentState[environment].missingOverrideReasons,
      attentionLevel: classifyAttentionLevel(
        environmentState[environment].overrideApprovals,
        environmentState[environment].missingOverrideReasons,
      ),
    }));
  const bucketState = approvers.reduce<
    Record<string, { deploymentCount: number; approvers: Record<string, boolean> }>
  >((memo, approver) => {
    const current = memo[approver.attentionLevel] || {
      deploymentCount: 0,
      approvers: {},
    };

    current.deploymentCount += approver.deploymentCount;
    current.approvers[approver.approvedBy] = true;
    memo[approver.attentionLevel] = current;
    return memo;
  }, {});

  return {
    approvedDeployments: approvedDeployments.length,
    overrideApprovals: approvedDeployments.filter((deployment) => readMetadataBoolean(deployment, 'approvedWithOverride')).length,
    missingOverrideReasons: approvedDeployments.filter(
      (deployment) =>
        readMetadataBoolean(deployment, 'approvedWithOverride') &&
        !deployment.approvalOverrideReason,
    ).length,
    productionOverrides: approvedDeployments.filter(
      (deployment) =>
        deployment.environment === 'production' &&
        readMetadataBoolean(deployment, 'approvedWithOverride'),
    ).length,
    attentionEnvironments: environmentRows.filter((environment) => environment.attentionLevel !== 'steady').length,
    byApprover: approvers,
    byEnvironment: environmentRows,
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        approvers: Object.keys(bucketState[bucket].approvers).sort(),
      })),
  };
}

function classifyAttentionLevel(
  overrideApprovals: number,
  missingOverrideReasons: number,
): string {
  if (missingOverrideReasons > 0) {
    return 'critical';
  }

  if (overrideApprovals > 0) {
    return 'watch';
  }

  return 'steady';
}

function readApprovalStatus(deployment: DeploymentRequestEntity): string | null {
  if (!deployment.metadata || typeof deployment.metadata.approvalStatus !== 'string') {
    return null;
  }

  return deployment.metadata.approvalStatus as string;
}

function readMetadataBoolean(deployment: DeploymentRequestEntity, key: string): boolean {
  return Boolean(deployment.metadata && typeof deployment.metadata[key] === 'boolean' && deployment.metadata[key]);
}
