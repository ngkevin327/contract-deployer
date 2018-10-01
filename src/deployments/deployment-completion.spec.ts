import { toDeploymentCompletion } from './deployment-completion';

describe('toDeploymentCompletion', () => {
  it('builds a confirmed completion payload from deployment metadata', () => {
    expect(
      toDeploymentCompletion({
        id: 'dep-201',
        status: 'succeeded',
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          confirmedAt: '2018-10-01T14:05:00.000Z',
          confirmedBlockNumber: 8123,
          phase: 'confirmed',
        },
      } as any),
    ).toEqual({
      deploymentId: 'dep-201',
      completedAt: '2018-10-01T14:05:00.000Z',
      confirmedBlockNumber: 8123,
      finalPhase: 'confirmed',
      signerKeyId: 'alias/deployments-production-mainnet',
      releaseId: null,
    });
  });

  it('falls back to failed phase when no confirmation metadata exists', () => {
    expect(
      toDeploymentCompletion({
        id: 'dep-202',
        status: 'failed',
        signerKeyId: null,
        updatedAt: new Date('2018-10-01T10:10:00-05:00'),
        metadata: {},
      } as any),
    ).toEqual({
      deploymentId: 'dep-202',
      completedAt: '2018-10-01T15:10:00.000Z',
      confirmedBlockNumber: null,
      finalPhase: 'failed',
      signerKeyId: null,
      releaseId: null,
    });
  });

  it('preserves release identity when completion metadata is summarized', () => {
    expect(
      toDeploymentCompletion({
        id: 'dep-203',
        releaseId: 'rel-203',
        status: 'succeeded',
        signerKeyId: 'alias/deployments-staging-testnet',
        metadata: {
          phase: 'confirmed',
        },
      } as any),
    ).toEqual({
      deploymentId: 'dep-203',
      completedAt: null,
      confirmedBlockNumber: null,
      finalPhase: 'confirmed',
      signerKeyId: 'alias/deployments-staging-testnet',
      releaseId: 'rel-203',
    });
  });
});
