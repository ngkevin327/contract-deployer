import { summarizeRollbackPlan } from './rollback-plan-summary';

describe('summarizeRollbackPlan', () => {
  it('counts required and optional rollback work', () => {
    expect(
      summarizeRollbackPlan([
        { name: 'wait-for-chain-finality', required: true, details: {} },
        { name: 'release-nonce-lease', required: true, details: {} },
        { name: 'notify-approval-chain', required: false, details: {} },
      ]),
    ).toEqual({
      totalSteps: 3,
      requiredSteps: 2,
      optionalSteps: 1,
      hasChainFinalityWait: true,
      hasApprovalNotification: true,
      hasArtifactArchive: false,
      hasSignerCleanup: false,
      includesRetryContext: false,
      stepNames: [
        'wait-for-chain-finality',
        'release-nonce-lease',
        'notify-approval-chain',
      ],
    });
  });

  it('detects retry context and artifact archival steps', () => {
    expect(
      summarizeRollbackPlan([
        { name: 'archive-broadcast-artifacts', required: false, details: {} },
        { name: 'capture-retry-context', required: false, details: {} },
        { name: 'emit-rollback-audit', required: true, details: {} },
      ]),
    ).toEqual({
      totalSteps: 3,
      requiredSteps: 1,
      optionalSteps: 2,
      hasChainFinalityWait: false,
      hasApprovalNotification: false,
      hasArtifactArchive: true,
      hasSignerCleanup: false,
      includesRetryContext: true,
      stepNames: [
        'archive-broadcast-artifacts',
        'capture-retry-context',
        'emit-rollback-audit',
      ],
    });
  });

  it('detects signer cleanup when rollback needs signer reconciliation', () => {
    expect(
      summarizeRollbackPlan([
        { name: 'reconcile-signer-session', required: false, details: {} },
      ]),
    ).toEqual({
      totalSteps: 1,
      requiredSteps: 0,
      optionalSteps: 1,
      hasChainFinalityWait: false,
      hasApprovalNotification: false,
      hasArtifactArchive: false,
      hasSignerCleanup: true,
      includesRetryContext: false,
      stepNames: ['reconcile-signer-session'],
    });
  });

  it('keeps signer cleanup distinct from approval notification', () => {
    expect(
      summarizeRollbackPlan([
        { name: 'notify-approval-chain', required: false, details: {} },
        { name: 'reconcile-signer-session', required: false, details: {} },
      ]),
    ).toEqual({
      totalSteps: 2,
      requiredSteps: 0,
      optionalSteps: 2,
      hasChainFinalityWait: false,
      hasApprovalNotification: true,
      hasArtifactArchive: false,
      hasSignerCleanup: true,
      includesRetryContext: false,
      stepNames: ['notify-approval-chain', 'reconcile-signer-session'],
    });
  });
});
