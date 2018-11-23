import { buildReleaseCollisionSummary } from './release-collision-summary';

describe('buildReleaseCollisionSummary', () => {
  it('summarizes duplicate release ids and contract targets', () => {
    expect(
      buildReleaseCollisionSummary([
        {
          id: 'dep-1',
          releaseId: 'rel-1',
          contractName: 'Treasury',
          environment: 'production',
          network: 'mainnet',
        },
        {
          id: 'dep-2',
          releaseId: 'rel-1',
          contractName: 'Treasury',
          environment: 'production',
          network: 'mainnet',
        },
        {
          id: 'dep-3',
          releaseId: 'rel-2',
          contractName: 'Treasury',
          environment: 'production',
          network: 'mainnet',
        },
      ] as any),
    ).toEqual({
      duplicateReleaseIds: 1,
      duplicateContractTargets: 1,
      affectedDeployments: 3,
      byReleaseId: [
        {
          releaseId: 'rel-1',
          deploymentCount: 2,
          environments: ['production'],
        },
      ],
      byContractTarget: [
        {
          contractTarget: 'Treasury:production:mainnet',
          deploymentCount: 3,
          releaseIds: ['rel-1', 'rel-2'],
        },
      ],
    });
  });

  it('returns empty aggregates when there are no collisions', () => {
    expect(
      buildReleaseCollisionSummary([
        {
          id: 'dep-10',
          releaseId: 'rel-10',
          contractName: 'Vault',
          environment: 'staging',
          network: 'rinkeby',
        },
      ] as any),
    ).toEqual({
      duplicateReleaseIds: 0,
      duplicateContractTargets: 0,
      affectedDeployments: 0,
      byReleaseId: [],
      byContractTarget: [],
    });
  });
});
