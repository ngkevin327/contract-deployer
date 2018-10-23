import { readDigestFingerprint } from './deployment-metadata';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface DeploymentDigestCoverage {
  totalSignedDeployments: number;
  withDigestFingerprint: number;
  withoutDigestFingerprint: number;
  byEnvironment: Array<{
    environment: string;
    totalSignedDeployments: number;
    withDigestFingerprint: number;
    withoutDigestFingerprint: number;
  }>;
  bySigner: Array<{
    signerKeyId: string;
    totalSignedDeployments: number;
    withDigestFingerprint: number;
    withoutDigestFingerprint: number;
  }>;
}

export function buildDeploymentDigestCoverage(
  deployments: DeploymentRequestEntity[],
): DeploymentDigestCoverage {
  const signedDeployments = deployments.filter(
    (deployment) => typeof deployment.signerKeyId === 'string' && deployment.signerKeyId.length > 0,
  );

  return {
    totalSignedDeployments: signedDeployments.length,
    withDigestFingerprint: signedDeployments.filter(
      (deployment) => Boolean(readDigestFingerprint(deployment)),
    ).length,
    withoutDigestFingerprint: signedDeployments.filter(
      (deployment) => !readDigestFingerprint(deployment),
    ).length,
    byEnvironment: buildCoverageBuckets(signedDeployments, (deployment) => deployment.environment),
    bySigner: buildCoverageBuckets(signedDeployments, (deployment) => deployment.signerKeyId as string),
  };
}

function buildCoverageBuckets(
  deployments: DeploymentRequestEntity[],
  keyReader: (deployment: DeploymentRequestEntity) => string,
): Array<{
  environment?: string;
  signerKeyId?: string;
  totalSignedDeployments: number;
  withDigestFingerprint: number;
  withoutDigestFingerprint: number;
}> {
  const buckets = deployments.reduce<
    Record<string, { totalSignedDeployments: number; withDigestFingerprint: number }>
  >((memo, deployment) => {
    const key = keyReader(deployment);
    const current = memo[key] || {
      totalSignedDeployments: 0,
      withDigestFingerprint: 0,
    };

    current.totalSignedDeployments += 1;

    if (readDigestFingerprint(deployment)) {
      current.withDigestFingerprint += 1;
    }

    memo[key] = current;
    return memo;
  }, {});

  return Object.keys(buckets)
    .sort()
    .map((key) => ({
      totalSignedDeployments: buckets[key].totalSignedDeployments,
      withDigestFingerprint: buckets[key].withDigestFingerprint,
      withoutDigestFingerprint:
        buckets[key].totalSignedDeployments - buckets[key].withDigestFingerprint,
      ...(key.indexOf('alias/') === 0
        ? { signerKeyId: key }
        : { environment: key }),
    }));
}
