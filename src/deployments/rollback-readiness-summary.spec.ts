import { buildRollbackReadinessSummary } from './rollback-readiness-summary';

describe('buildRollbackReadinessSummary', () => {
  it('summarizes rollback plan readiness by environment and band', () => {
    expect(
      buildRollbackReadinessSummary([
        {
          id: 'dep-1',
          releaseId: 'rel-1',
          environment: 'production',
          status: 'failed',
          rollbackPlan: [
            {
              name: 'wait-for-chain-finality',
              required: true,
              details: {},
            },
            {
              name: 'release-nonce-lease',
              required: true,
              details: {},
            },
            {
              name: 'reconcile-signer-session',
              required: false,
              details: {},
            },
          ],
        },
        {
          id: 'dep-2',
          releaseId: 'rel-2',
          environment: 'staging',
          status: 'ready',
          rollbackPlan: [
            {
              name: 'release-nonce-lease',
              required: true,
              details: {},
            },
            {
              name: 'emit-rollback-audit',
              required: true,
              details: {},
            },
          ],
        },
        {
          id: 'dep-3',
          releaseId: 'rel-3',
          environment: 'production',
          status: 'broadcasting',
          rollbackPlan: [
            {
              name: 'wait-for-chain-finality',
              required: true,
              details: {},
            },
            {
              name: 'release-nonce-lease',
              required: true,
              details: {},
            },
            {
              name: 'clear-broadcast-snapshot',
              required: true,
              details: {},
            },
            {
              name: 'emit-rollback-audit',
              required: true,
              details: {},
            },
          ],
        },
      ] as any),
    ).toEqual({
      deploymentsWithRollbackPlan: 3,
      activeRollbackRisk: 2,
      plansRequiringChainFinalityWait: 2,
      plansMissingSignerCleanup: 2,
      averageRequiredSteps: 2.7,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          activeRollbackRisk: 2,
          averageRequiredSteps: 3,
          plansRequiringChainFinalityWait: 2,
        },
        {
          environment: 'staging',
          deploymentCount: 1,
          activeRollbackRisk: 0,
          averageRequiredSteps: 2,
          plansRequiringChainFinalityWait: 0,
        },
      ],
      readinessBands: [
        {
          band: 'light',
          deploymentCount: 1,
          releases: ['rel-2'],
        },
        {
          band: 'managed',
          deploymentCount: 1,
          releases: ['rel-1'],
        },
        {
          band: 'watch',
          deploymentCount: 1,
          releases: ['rel-3'],
        },
      ],
    });
  });

  it('returns empty readiness aggregates without rollback plans', () => {
    expect(buildRollbackReadinessSummary([] as any)).toEqual({
      deploymentsWithRollbackPlan: 0,
      activeRollbackRisk: 0,
      plansRequiringChainFinalityWait: 0,
      plansMissingSignerCleanup: 0,
      averageRequiredSteps: 0,
      byEnvironment: [],
      readinessBands: [],
    });
  });

  it('treats large required rollback plans as heavy readiness work', () => {
    expect(
      buildRollbackReadinessSummary([
        {
          id: 'dep-10',
          releaseId: 'rel-10',
          environment: 'production',
          status: 'rolling_back',
          rollbackPlan: [
            { name: 'wait-for-chain-finality', required: true, details: {} },
            { name: 'release-nonce-lease', required: true, details: {} },
            { name: 'clear-broadcast-snapshot', required: true, details: {} },
            { name: 'emit-rollback-audit', required: true, details: {} },
            { name: 'reconcile-signer-session', required: true, details: {} },
          ],
        },
      ] as any),
    ).toEqual({
      deploymentsWithRollbackPlan: 1,
      activeRollbackRisk: 1,
      plansRequiringChainFinalityWait: 1,
      plansMissingSignerCleanup: 0,
      averageRequiredSteps: 5,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 1,
          activeRollbackRisk: 1,
          averageRequiredSteps: 5,
          plansRequiringChainFinalityWait: 1,
        },
      ],
      readinessBands: [
        {
          band: 'heavy',
          deploymentCount: 1,
          releases: ['rel-10'],
        },
      ],
    });
  });
});
