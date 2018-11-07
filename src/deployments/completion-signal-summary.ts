import { toDeploymentCompletion } from './deployment-completion';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface CompletionSignalSummary {
  totalCompletions: number;
  confirmedCompletions: number;
  failedCompletions: number;
  completionsWithoutTimestamp: number;
  bySigner: Array<{
    signerKeyId: string;
    deploymentCount: number;
    confirmedCompletions: number;
    failedCompletions: number;
    completionsWithoutTimestamp: number;
  }>;
  byRelease: Array<{
    releaseId: string;
    deploymentCount: number;
    finalPhases: string[];
    signerKeyIds: string[];
  }>;
}

export function buildCompletionSignalSummary(
  deployments: DeploymentRequestEntity[],
): CompletionSignalSummary {
  const completions = deployments
    .map((deployment) => toDeploymentCompletion(deployment))
    .filter((completion) => completion.finalPhase !== 'unknown' || completion.completedAt !== null);
  const signerState = completions.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        confirmedCompletions: number;
        failedCompletions: number;
        completionsWithoutTimestamp: number;
      }
    >
  >((memo, completion) => {
    const signerKeyId = completion.signerKeyId || 'unknown';
    const current = memo[signerKeyId] || {
      deploymentCount: 0,
      confirmedCompletions: 0,
      failedCompletions: 0,
      completionsWithoutTimestamp: 0,
    };

    current.deploymentCount += 1;

    if (completion.finalPhase === 'confirmed') {
      current.confirmedCompletions += 1;
    }

    if (completion.finalPhase === 'failed') {
      current.failedCompletions += 1;
    }

    if (!completion.completedAt) {
      current.completionsWithoutTimestamp += 1;
    }

    memo[signerKeyId] = current;
    return memo;
  }, {});
  const releaseState = completions.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        finalPhases: Record<string, boolean>;
        signerKeyIds: Record<string, boolean>;
      }
    >
  >((memo, completion) => {
    const releaseId = completion.releaseId || 'unknown';
    const current = memo[releaseId] || {
      deploymentCount: 0,
      finalPhases: {},
      signerKeyIds: {},
    };

    current.deploymentCount += 1;
    current.finalPhases[completion.finalPhase] = true;

    if (completion.signerKeyId) {
      current.signerKeyIds[completion.signerKeyId] = true;
    }

    memo[releaseId] = current;
    return memo;
  }, {});

  return {
    totalCompletions: completions.length,
    confirmedCompletions: completions.filter((completion) => completion.finalPhase === 'confirmed').length,
    failedCompletions: completions.filter((completion) => completion.finalPhase === 'failed').length,
    completionsWithoutTimestamp: completions.filter((completion) => !completion.completedAt).length,
    bySigner: Object.keys(signerState)
      .sort()
      .map((signerKeyId) => ({
        signerKeyId,
        deploymentCount: signerState[signerKeyId].deploymentCount,
        confirmedCompletions: signerState[signerKeyId].confirmedCompletions,
        failedCompletions: signerState[signerKeyId].failedCompletions,
        completionsWithoutTimestamp: signerState[signerKeyId].completionsWithoutTimestamp,
      })),
    byRelease: Object.keys(releaseState)
      .sort()
      .map((releaseId) => ({
        releaseId,
        deploymentCount: releaseState[releaseId].deploymentCount,
        finalPhases: Object.keys(releaseState[releaseId].finalPhases).sort(),
        signerKeyIds: Object.keys(releaseState[releaseId].signerKeyIds).sort(),
      })),
  };
}
