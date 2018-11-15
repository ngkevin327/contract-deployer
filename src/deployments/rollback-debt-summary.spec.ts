import { buildRollbackDebtSummary } from './rollback-debt-summary';

describe('buildRollbackDebtSummary', () => {
  it('summarizes rollback debt across failed deployments', () => {
    expect(
      buildRollbackDebtSummary([
        {
          id: 'dep-1',
          environment: 'production',
          status: 'failed',
          rollbackPlan: {
            steps: ['revoke-role'],
          },
          metadata: {
            rollbackRequiredSteps: 2,
          },
        },
        {
          id: 'dep-2',
          environment: 'production',
          status: 'failed',
          rollbackPlan: null,
          metadata: {
            rollbackRequiredSteps: 1,
          },
        },
        {
          id: 'dep-3',
          environment: 'staging',
          status: 'failed',
          rollbackPlan: {
            steps: [],
          },
          metadata: {
            rollbackRequiredSteps: 0,
          },
        },
      ] as any),
    ).toEqual({
      failedDeployments: 3,
      deploymentsNeedingRollback: 2,
      missingRollbackPlans: 1,
      blockingRollbackSteps: 3,
      byEnvironment: [
        {
          environment: 'production',
          failedDeployments: 2,
          deploymentsNeedingRollback: 2,
          missingRollbackPlans: 1,
          blockingRollbackSteps: 3,
        },
        {
          environment: 'staging',
          failedDeployments: 1,
          deploymentsNeedingRollback: 0,
          missingRollbackPlans: 0,
          blockingRollbackSteps: 0,
        },
      ],
      buckets: [
        {
          bucket: 'action-required',
          deploymentCount: 1,
          statuses: ['failed'],
        },
        {
          bucket: 'covered',
          deploymentCount: 1,
          statuses: ['failed'],
        },
        {
          bucket: 'missing-plan',
          deploymentCount: 1,
          statuses: ['failed'],
        },
      ],
    });
  });

  it('returns not-failed for active deployments', () => {
    expect(
      buildRollbackDebtSummary([
        {
          id: 'dep-10',
          environment: 'sandbox',
          status: 'ready',
          rollbackPlan: null,
          metadata: {},
        },
      ] as any),
    ).toEqual({
      failedDeployments: 0,
      deploymentsNeedingRollback: 0,
      missingRollbackPlans: 0,
      blockingRollbackSteps: 0,
      byEnvironment: [],
      buckets: [
        {
          bucket: 'not-failed',
          deploymentCount: 1,
          statuses: ['ready'],
        },
      ],
    });
  });
});
