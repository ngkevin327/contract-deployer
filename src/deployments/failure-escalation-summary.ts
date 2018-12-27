import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface FailureEscalationSummary {
  failedDeployments: number;
  escalationRequired: number;
  retryableFailures: number;
  unresolvedEscalations: number;
  attentionActions: number;
  byAction: Array<{
    operatorAction: string;
    deploymentCount: number;
    escalationRequired: number;
    retryableFailures: number;
    unresolvedEscalations: number;
    attentionLevel: string;
  }>;
  byFailureCategory: Array<{
    category: string;
    deploymentCount: number;
    escalationRequired: number;
    unresolvedEscalations: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    operatorActions: string[];
  }>;
}

export function buildFailureEscalationSummary(
  deployments: DeploymentRequestEntity[],
): FailureEscalationSummary {
  const failedDeployments = deployments.filter((deployment) => deployment.status === DeploymentStatus.Failed);
  const actionState = failedDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        escalationRequired: number;
        retryableFailures: number;
        unresolvedEscalations: number;
      }
    >
  >((memo, deployment) => {
    const operatorAction = readMetadataString(deployment, 'failureOperatorAction') || 'review';
    const current = memo[operatorAction] || {
      deploymentCount: 0,
      escalationRequired: 0,
      retryableFailures: 0,
      unresolvedEscalations: 0,
    };

    current.deploymentCount += 1;

    if (requiresEscalation(deployment)) {
      current.escalationRequired += 1;
    }

    if (readMetadataBoolean(deployment, 'retryableFailure')) {
      current.retryableFailures += 1;
    }

    if (!readMetadataBoolean(deployment, 'recoveredFromFailure')) {
      current.unresolvedEscalations += 1;
    }

    memo[operatorAction] = current;
    return memo;
  }, {});
  const categoryState = failedDeployments.reduce<
    Record<string, { deploymentCount: number; escalationRequired: number; unresolvedEscalations: number }>
  >((memo, deployment) => {
    const category = readMetadataString(deployment, 'failureCategory') || 'unknown';
    const current = memo[category] || {
      deploymentCount: 0,
      escalationRequired: 0,
      unresolvedEscalations: 0,
    };

    current.deploymentCount += 1;

    if (requiresEscalation(deployment)) {
      current.escalationRequired += 1;
    }

    if (requiresEscalation(deployment) && !readMetadataBoolean(deployment, 'recoveredFromFailure')) {
      current.unresolvedEscalations += 1;
    }

    memo[category] = current;
    return memo;
  }, {});
  const actions = Object.keys(actionState)
    .sort()
    .map((operatorAction) => ({
      operatorAction,
      deploymentCount: actionState[operatorAction].deploymentCount,
      escalationRequired: actionState[operatorAction].escalationRequired,
      retryableFailures: actionState[operatorAction].retryableFailures,
      unresolvedEscalations: actionState[operatorAction].unresolvedEscalations,
      attentionLevel: classifyAttentionLevel(
        actionState[operatorAction].escalationRequired,
        actionState[operatorAction].unresolvedEscalations,
      ),
    }));
  const bucketState = actions.reduce<
    Record<string, { deploymentCount: number; operatorActions: Record<string, boolean> }>
  >((memo, action) => {
    const current = memo[action.attentionLevel] || {
      deploymentCount: 0,
      operatorActions: {},
    };

    current.deploymentCount += action.deploymentCount;
    current.operatorActions[action.operatorAction] = true;
    memo[action.attentionLevel] = current;
    return memo;
  }, {});

  return {
    failedDeployments: failedDeployments.length,
    escalationRequired: failedDeployments.filter((deployment) => requiresEscalation(deployment)).length,
    retryableFailures: failedDeployments.filter((deployment) => readMetadataBoolean(deployment, 'retryableFailure')).length,
    unresolvedEscalations: failedDeployments.filter(
      (deployment) => requiresEscalation(deployment) && !readMetadataBoolean(deployment, 'recoveredFromFailure'),
    ).length,
    attentionActions: actions.filter((action) => action.attentionLevel !== 'steady').length,
    byAction: actions,
    byFailureCategory: Object.keys(categoryState)
      .sort()
      .map((category) => ({
        category,
        deploymentCount: categoryState[category].deploymentCount,
        escalationRequired: categoryState[category].escalationRequired,
        unresolvedEscalations: categoryState[category].unresolvedEscalations,
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        operatorActions: Object.keys(bucketState[bucket].operatorActions).sort(),
      })),
  };
}

function classifyAttentionLevel(
  escalationRequired: number,
  unresolvedEscalations: number,
): string {
  if (unresolvedEscalations > 0) {
    return 'critical';
  }

  if (escalationRequired > 0) {
    return 'watch';
  }

  return 'steady';
}

function requiresEscalation(deployment: DeploymentRequestEntity): boolean {
  return Boolean(
    readMetadataString(deployment, 'failureOperatorAction') &&
      readMetadataString(deployment, 'failureOperatorAction') !== 'retry',
  );
}

function readMetadataString(deployment: DeploymentRequestEntity, key: string): string | null {
  if (!deployment.metadata || typeof deployment.metadata[key] !== 'string') {
    return null;
  }

  return deployment.metadata[key] as string;
}

function readMetadataBoolean(deployment: DeploymentRequestEntity, key: string): boolean {
  return Boolean(deployment.metadata && typeof deployment.metadata[key] === 'boolean' && deployment.metadata[key]);
}
