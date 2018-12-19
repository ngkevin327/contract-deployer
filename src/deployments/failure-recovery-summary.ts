import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

export interface FailureRecoverySummary {
  failedDeployments: number;
  retryableFailures: number;
  recoveredDeployments: number;
  pendingRecoveryDeployments: number;
  exhaustedRecoveries: number;
  blockedFailures: number;
  byFailureCategory: Array<{
    category: string;
    deploymentCount: number;
    recoveredDeployments: number;
    retryableFailures: number;
    exhaustedRecoveries: number;
    blockedFailures: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    categories: string[];
  }>;
}

export function buildFailureRecoverySummary(
  deployments: DeploymentRequestEntity[],
  maxAttempts = 4,
): FailureRecoverySummary {
  const failedDeployments = deployments.filter((deployment) => deployment.status === DeploymentStatus.Failed);
  const categoryState = failedDeployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        recoveredDeployments: number;
        retryableFailures: number;
        exhaustedRecoveries: number;
        blockedFailures: number;
      }
    >
  >((memo, deployment) => {
    const category = readMetadataString(deployment, 'failureCategory') || 'unknown';
    const current = memo[category] || {
      deploymentCount: 0,
      recoveredDeployments: 0,
      retryableFailures: 0,
      exhaustedRecoveries: 0,
      blockedFailures: 0,
    };

    current.deploymentCount += 1;

    if (readMetadataBoolean(deployment, 'retryableFailure')) {
      current.retryableFailures += 1;
    }

    if (readMetadataBoolean(deployment, 'recoveredFromFailure')) {
      current.recoveredDeployments += 1;
    }

    if (isExhaustedRecovery(deployment, maxAttempts)) {
      current.exhaustedRecoveries += 1;
    }

    if (classifyRecoveryBucket(deployment, maxAttempts) === 'blocked') {
      current.blockedFailures += 1;
    }

    memo[category] = current;
    return memo;
  }, {});
  const bucketState = failedDeployments.reduce<
    Record<string, { deploymentCount: number; categories: Record<string, boolean> }>
  >((memo, deployment) => {
    const category = readMetadataString(deployment, 'failureCategory') || 'unknown';
    const bucket = classifyRecoveryBucket(deployment, maxAttempts);
    const current = memo[bucket] || {
      deploymentCount: 0,
      categories: {},
    };

    current.deploymentCount += 1;
    current.categories[category] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    failedDeployments: failedDeployments.length,
    retryableFailures: failedDeployments.filter((deployment) => readMetadataBoolean(deployment, 'retryableFailure')).length,
    recoveredDeployments: failedDeployments.filter((deployment) => readMetadataBoolean(deployment, 'recoveredFromFailure')).length,
    pendingRecoveryDeployments: failedDeployments.filter((deployment) => classifyRecoveryBucket(deployment, maxAttempts) === 'pending-recovery').length,
    exhaustedRecoveries: failedDeployments.filter((deployment) => isExhaustedRecovery(deployment, maxAttempts)).length,
    blockedFailures: failedDeployments.filter((deployment) => classifyRecoveryBucket(deployment, maxAttempts) === 'blocked').length,
    byFailureCategory: Object.keys(categoryState)
      .sort()
      .map((category) => ({
        category,
        deploymentCount: categoryState[category].deploymentCount,
        recoveredDeployments: categoryState[category].recoveredDeployments,
        retryableFailures: categoryState[category].retryableFailures,
        exhaustedRecoveries: categoryState[category].exhaustedRecoveries,
        blockedFailures: categoryState[category].blockedFailures,
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        categories: Object.keys(bucketState[bucket].categories).sort(),
      })),
  };
}

function classifyRecoveryBucket(
  deployment: DeploymentRequestEntity,
  maxAttempts: number,
): string {
  if (readMetadataBoolean(deployment, 'recoveredFromFailure')) {
    return 'recovered';
  }

  if (isExhaustedRecovery(deployment, maxAttempts)) {
    return 'exhausted';
  }

  if (readMetadataBoolean(deployment, 'retryableFailure')) {
    return 'pending-recovery';
  }

  return 'blocked';
}

function isExhaustedRecovery(
  deployment: DeploymentRequestEntity,
  maxAttempts: number,
): boolean {
  return Boolean(readMetadataBoolean(deployment, 'retryableFailure') && deployment.attemptCount >= maxAttempts);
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
