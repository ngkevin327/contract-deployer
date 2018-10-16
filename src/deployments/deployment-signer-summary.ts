import { readDigestFingerprint } from './deployment-metadata';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface DeploymentSignerSummary {
  totalSignedDeployments: number;
  deploymentsWithFingerprint: number;
  bySigner: Array<{
    signerKeyId: string;
    count: number;
    withFingerprint: number;
  }>;
}

export function buildDeploymentSignerSummary(
  deployments: DeploymentRequestEntity[],
): DeploymentSignerSummary {
  const signedDeployments = deployments.filter(
    (deployment) => typeof deployment.signerKeyId === 'string' && deployment.signerKeyId.length > 0,
  );
  const signerBuckets = signedDeployments.reduce<
    Record<string, { count: number; withFingerprint: number }>
  >((memo, deployment) => {
    const signerKeyId = deployment.signerKeyId as string;
    const current = memo[signerKeyId] || {
      count: 0,
      withFingerprint: 0,
    };

    current.count += 1;

    if (readDigestFingerprint(deployment)) {
      current.withFingerprint += 1;
    }

    memo[signerKeyId] = current;
    return memo;
  }, {});

  return {
    totalSignedDeployments: signedDeployments.length,
    deploymentsWithFingerprint: signedDeployments.filter(
      (deployment) => Boolean(readDigestFingerprint(deployment)),
    ).length,
    bySigner: Object.keys(signerBuckets)
      .sort()
      .map((signerKeyId) => ({
        signerKeyId,
        ...signerBuckets[signerKeyId],
      })),
  };
}
