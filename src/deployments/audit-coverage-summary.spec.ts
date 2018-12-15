import { buildAuditCoverageSummary } from './audit-coverage-summary';

describe('buildAuditCoverageSummary', () => {
  it('summarizes audit field coverage by environment', () => {
    expect(
      buildAuditCoverageSummary([
        {
          id: 'dep-1',
          environment: 'production',
          lastTransitionAt: new Date('2018-12-15T10:00:00.000Z'),
          signerKeyId: 'kms-prod',
          metadata: {
            phase: 'confirming',
          },
        },
        {
          id: 'dep-2',
          environment: 'production',
          lastTransitionAt: null,
          signerKeyId: null,
          metadata: {},
        },
        {
          id: 'dep-3',
          environment: 'staging',
          lastTransitionAt: new Date('2018-12-15T10:02:00.000Z'),
          signerKeyId: null,
          metadata: {
            phase: 'pending',
          },
        },
      ] as any),
    ).toEqual({
      totalDeployments: 3,
      deploymentsWithTransitions: 2,
      deploymentsWithPhase: 2,
      deploymentsWithSigner: 1,
      incompleteAuditDeployments: 1,
      latePhaseWithoutSigner: 0,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 2,
          deploymentsWithTransitions: 1,
          deploymentsWithPhase: 1,
          deploymentsWithSigner: 1,
          incompleteAuditDeployments: 1,
          latePhaseWithoutSigner: 0,
        },
        {
          environment: 'staging',
          deploymentCount: 1,
          deploymentsWithTransitions: 1,
          deploymentsWithPhase: 1,
          deploymentsWithSigner: 0,
          incompleteAuditDeployments: 0,
          latePhaseWithoutSigner: 0,
        },
      ],
      buckets: [
        {
          bucket: 'covered',
          deploymentCount: 1,
          environments: ['production'],
        },
        {
          bucket: 'incomplete',
          deploymentCount: 1,
          environments: ['production'],
        },
        {
          bucket: 'unsigned',
          deploymentCount: 1,
          environments: ['staging'],
        },
      ],
    });
  });

  it('treats pending rows without a signer as covered when phase data exists', () => {
    expect(
      buildAuditCoverageSummary([
        {
          id: 'dep-10',
          environment: 'development',
          lastTransitionAt: new Date('2018-12-15T10:00:00.000Z'),
          signerKeyId: null,
          metadata: {
            phase: 'pending',
          },
        },
      ] as any),
    ).toEqual({
      totalDeployments: 1,
      deploymentsWithTransitions: 1,
      deploymentsWithPhase: 1,
      deploymentsWithSigner: 0,
      incompleteAuditDeployments: 0,
      latePhaseWithoutSigner: 0,
      byEnvironment: [
        {
          environment: 'development',
          deploymentCount: 1,
          deploymentsWithTransitions: 1,
          deploymentsWithPhase: 1,
          deploymentsWithSigner: 0,
          incompleteAuditDeployments: 0,
          latePhaseWithoutSigner: 0,
        },
      ],
      buckets: [
        {
          bucket: 'unsigned',
          deploymentCount: 1,
          environments: ['development'],
        },
      ],
    });
  });

  it('tracks later phases that are still missing signer context', () => {
    expect(
      buildAuditCoverageSummary([
        {
          id: 'dep-20',
          environment: 'production',
          lastTransitionAt: new Date('2018-12-15T10:00:00.000Z'),
          signerKeyId: null,
          metadata: {
            phase: 'broadcasted',
          },
        },
      ] as any),
    ).toEqual({
      totalDeployments: 1,
      deploymentsWithTransitions: 1,
      deploymentsWithPhase: 1,
      deploymentsWithSigner: 0,
      incompleteAuditDeployments: 1,
      latePhaseWithoutSigner: 1,
      byEnvironment: [
        {
          environment: 'production',
          deploymentCount: 1,
          deploymentsWithTransitions: 1,
          deploymentsWithPhase: 1,
          deploymentsWithSigner: 0,
          incompleteAuditDeployments: 1,
          latePhaseWithoutSigner: 1,
        },
      ],
      buckets: [
        {
          bucket: 'incomplete',
          deploymentCount: 1,
          environments: ['production'],
        },
      ],
    });
  });
});
