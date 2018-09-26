import { RollbackStep } from './rollback-plan';

export interface RollbackPlanSummary {
  totalSteps: number;
  requiredSteps: number;
  optionalSteps: number;
  hasChainFinalityWait: boolean;
  hasApprovalNotification: boolean;
  hasArtifactArchive: boolean;
  hasSignerCleanup: boolean;
  includesRetryContext: boolean;
  stepNames: string[];
}

export function summarizeRollbackPlan(steps: RollbackStep[]): RollbackPlanSummary {
  const stepNames = steps.map((step) => step.name);

  return {
    totalSteps: steps.length,
    requiredSteps: steps.filter((step) => step.required).length,
    optionalSteps: steps.filter((step) => !step.required).length,
    hasChainFinalityWait: stepNames.includes('wait-for-chain-finality'),
    hasApprovalNotification: stepNames.includes('notify-approval-chain'),
    hasArtifactArchive: stepNames.includes('archive-broadcast-artifacts'),
    hasSignerCleanup: stepNames.includes('reconcile-signer-session'),
    includesRetryContext: stepNames.includes('capture-retry-context'),
    stepNames,
  };
}
