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

  it('does not mark active confirmations as completed when the phase advanced too early', () => {
    expect(
      toDeploymentCompletion({
        id: 'dep-204',
        releaseId: 'rel-204',
        status: 'confirming',
        signerKeyId: 'alias/deployments-production-mainnet',
        metadata: {
          phase: 'confirmed',
          confirmationStartedAt: '2018-11-08T13:00:00.000Z',
        },
      } as any),
    ).toEqual({
      deploymentId: 'dep-204',
      completedAt: null,
      confirmedBlockNumber: null,
      finalPhase: 'unknown',
      signerKeyId: 'alias/deployments-production-mainnet',
      releaseId: 'rel-204',
    });
  });

  it('accepts successful completions when confirmation timing exists without a final timestamp', () => {
    expect(
      toDeploymentCompletion({
        id: 'dep-205',
        releaseId: 'rel-205',
        status: 'succeeded',
        signerKeyId: 'alias/deployments-staging-rinkeby',
        metadata: {
          confirmationStartedAt: '2018-11-08T13:05:00.000Z',
        },
      } as any),
    ).toEqual({
      deploymentId: 'dep-205',
      completedAt: null,
      confirmedBlockNumber: null,
      finalPhase: 'confirmed',
      signerKeyId: 'alias/deployments-staging-rinkeby',
      releaseId: 'rel-205',
    });
  });

  it('keeps failed deployments confirmed when the chain already reported confirmation', () => {
    expect(
      toDeploymentCompletion({
        id: 'dep-206',
        releaseId: 'rel-206',
        status: 'failed',
        signerKeyId: null,
        metadata: {
          phase: 'confirmed',
          confirmedAt: '2018-11-08T13:20:00.000Z',
        },
      } as any),
    ).toEqual({
      deploymentId: 'dep-206',
      completedAt: '2018-11-08T13:20:00.000Z',
      confirmedBlockNumber: null,
      finalPhase: 'confirmed',
      signerKeyId: null,
      releaseId: 'rel-206',
    });
  });
});
