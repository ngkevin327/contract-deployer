import { DeploymentRequestEntity } from './deployment-request.entity';

export interface AuditCoverageSummary {
  totalDeployments: number;
  deploymentsWithTransitions: number;
  deploymentsWithPhase: number;
  deploymentsWithSigner: number;
  incompleteAuditDeployments: number;
  latePhaseWithoutSigner: number;
  byEnvironment: Array<{
    environment: string;
    deploymentCount: number;
    deploymentsWithTransitions: number;
    deploymentsWithPhase: number;
    deploymentsWithSigner: number;
    incompleteAuditDeployments: number;
    latePhaseWithoutSigner: number;
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    environments: string[];
  }>;
}

export function buildAuditCoverageSummary(
  deployments: DeploymentRequestEntity[],
): AuditCoverageSummary {
  const environmentState = deployments.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        deploymentsWithTransitions: number;
        deploymentsWithPhase: number;
        deploymentsWithSigner: number;
        incompleteAuditDeployments: number;
        latePhaseWithoutSigner: number;
      }
    >
  >((memo, deployment) => {
    const environment = deployment.environment || 'unknown';
    const current = memo[environment] || {
      deploymentCount: 0,
      deploymentsWithTransitions: 0,
      deploymentsWithPhase: 0,
      deploymentsWithSigner: 0,
      incompleteAuditDeployments: 0,
      latePhaseWithoutSigner: 0,
    };

    current.deploymentCount += 1;

    if (deployment.lastTransitionAt) {
      current.deploymentsWithTransitions += 1;
    }

    if (readMetadataString(deployment, 'phase')) {
      current.deploymentsWithPhase += 1;
    }

    if (deployment.signerKeyId) {
      current.deploymentsWithSigner += 1;
    }

    if (isAuditIncomplete(deployment)) {
      current.incompleteAuditDeployments += 1;
    }

    if (isLatePhaseWithoutSigner(deployment)) {
      current.latePhaseWithoutSigner += 1;
    }

    memo[environment] = current;
    return memo;
  }, {});
  const bucketState = deployments.reduce<
    Record<string, { deploymentCount: number; environments: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyAuditBucket(deployment);
    const current = memo[bucket] || {
      deploymentCount: 0,
      environments: {},
    };

    current.deploymentCount += 1;
    current.environments[deployment.environment || 'unknown'] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    totalDeployments: deployments.length,
    deploymentsWithTransitions: deployments.filter((deployment) => Boolean(deployment.lastTransitionAt)).length,
    deploymentsWithPhase: deployments.filter((deployment) => Boolean(readMetadataString(deployment, 'phase'))).length,
    deploymentsWithSigner: deployments.filter((deployment) => Boolean(deployment.signerKeyId)).length,
    incompleteAuditDeployments: deployments.filter((deployment) => isAuditIncomplete(deployment)).length,
    latePhaseWithoutSigner: deployments.filter((deployment) => isLatePhaseWithoutSigner(deployment)).length,
    byEnvironment: Object.keys(environmentState)
      .sort()
      .map((environment) => ({
        environment,
        deploymentCount: environmentState[environment].deploymentCount,
        deploymentsWithTransitions: environmentState[environment].deploymentsWithTransitions,
        deploymentsWithPhase: environmentState[environment].deploymentsWithPhase,
        deploymentsWithSigner: environmentState[environment].deploymentsWithSigner,
        incompleteAuditDeployments: environmentState[environment].incompleteAuditDeployments,
        latePhaseWithoutSigner: environmentState[environment].latePhaseWithoutSigner,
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

function readMetadataString(deployment: DeploymentRequestEntity, key: string): string | null {
  if (!deployment.metadata || typeof deployment.metadata[key] !== 'string') {
    return null;
  }

  return deployment.metadata[key] as string;
}

function isAuditIncomplete(deployment: DeploymentRequestEntity): boolean {
  return !deployment.lastTransitionAt
    || !readMetadataString(deployment, 'phase')
    || (!deployment.signerKeyId && readMetadataString(deployment, 'phase') !== 'pending');
}

function isLatePhaseWithoutSigner(deployment: DeploymentRequestEntity): boolean {
  const phase = readMetadataString(deployment, 'phase');

  return Boolean(
    phase
      && phase !== 'pending'
      && phase !== 'validating'
      && !deployment.signerKeyId,
  );
}

function classifyAuditBucket(deployment: DeploymentRequestEntity): string {
  if (isAuditIncomplete(deployment)) {
    return 'incomplete';
  }

  if (!deployment.signerKeyId) {
    return 'unsigned';
  }

  return 'covered';
}
