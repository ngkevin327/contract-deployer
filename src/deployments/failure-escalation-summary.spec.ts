import { buildFailureEscalationSummary } from './failure-escalation-summary';

describe('buildFailureEscalationSummary', () => {
  it('summarizes failure escalation demand by operator action', () => {
    expect(
      buildFailureEscalationSummary([
        {
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
            failureOperatorAction: 'inspect-rpc',
            retryableFailure: true,
          },
        },
        {
          status: 'failed',
          metadata: {
            failureCategory: 'rpc',
            failureOperatorAction: 'retry',
            retryableFailure: true,
            recoveredFromFailure: true,
          },
        },
        {
          status: 'failed',
          metadata: {
            failureCategory: 'approval',
            failureOperatorAction: 'review-approval',
            retryableFailure: false,
          },
        },
      ] as any),
    ).toEqual({
      failedDeployments: 3,
      escalationRequired: 2,
      retryableFailures: 2,
      unresolvedEscalations: 2,
      attentionActions: 2,
      byAction: [
        {
          operatorAction: 'inspect-rpc',
          deploymentCount: 1,
          escalationRequired: 1,
          retryableFailures: 1,
          unresolvedEscalations: 1,
          attentionLevel: 'critical',
        },
        {
          operatorAction: 'retry',
          deploymentCount: 1,
          escalationRequired: 0,
          retryableFailures: 1,
          unresolvedEscalations: 0,
          attentionLevel: 'steady',
        },
        {
          operatorAction: 'review-approval',
          deploymentCount: 1,
          escalationRequired: 1,
          retryableFailures: 0,
          unresolvedEscalations: 1,
          attentionLevel: 'critical',
        },
      ],
      byFailureCategory: [
        {
          category: 'approval',
          deploymentCount: 1,
          escalationRequired: 1,
          unresolvedEscalations: 1,
        },
        {
          category: 'rpc',
          deploymentCount: 2,
          escalationRequired: 1,
          unresolvedEscalations: 1,
        },
      ],
      buckets: [
        {
          bucket: 'critical',
          deploymentCount: 2,
          operatorActions: ['inspect-rpc', 'review-approval'],
        },
        {
          bucket: 'steady',
          deploymentCount: 1,
          operatorActions: ['retry'],
        },
      ],
    });
  });

  it('returns empty escalation counts when there are no failures', () => {
    expect(
      buildFailureEscalationSummary([
        {
          status: 'ready',
          metadata: {},
        },
      ] as any),
    ).toEqual({
      failedDeployments: 0,
      escalationRequired: 0,
      retryableFailures: 0,
      unresolvedEscalations: 0,
      attentionActions: 0,
      byAction: [],
      byFailureCategory: [],
      buckets: [],
    });
  });
});
