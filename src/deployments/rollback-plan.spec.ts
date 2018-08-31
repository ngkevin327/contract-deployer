import { RollbackPlanBuilder } from './rollback-plan';

describe('RollbackPlanBuilder', () => {
  it('includes chain finality waits for signed transactions', () => {
    const builder = new RollbackPlanBuilder();

    expect(
      builder.build({
        id: 'dep-40',
        releaseId: 'rel-40',
        requestedBy: 'platform',
        network: 'mainnet',
        signedTransactionHash: '0xabc',
        metadata: {},
      } as any),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'wait-for-chain-finality',
          required: true,
        }),
      ]),
    );
  });

  it('adds artifact archival only when deployment metadata contains artifacts', () => {
    const builder = new RollbackPlanBuilder();

    const plan = builder.build({
        id: 'dep-41',
        releaseId: 'rel-41',
        requestedBy: 'platform',
        network: 'rinkeby',
        signedTransactionHash: null,
        metadata: {
          broadcastArtifactBucket: 'deployment-artifacts',
      },
    } as any);

    expect(plan).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'archive-broadcast-artifacts',
          required: false,
        }),
      ]),
    );
  });

  it('adds snapshot cleanup when a deployment has already entered chain submission', () => {
    const builder = new RollbackPlanBuilder();

    const plan = builder.build({
      id: 'dep-42',
      releaseId: 'rel-42',
      requestedBy: 'platform',
      environment: 'staging',
      network: 'rinkeby',
      status: 'broadcasting',
      currentStep: 'submitted-to-network',
      signedTransactionHash: null,
      metadata: {
        txHash: '0xbeef',
      },
    } as any);

    expect(plan).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'clear-broadcast-snapshot',
          required: true,
          details: expect.objectContaining({
            txHash: '0xbeef',
          }),
        }),
      ]),
    );
  });

  it('captures approval and retry context for operator follow-up', () => {
    const builder = new RollbackPlanBuilder();

    const plan = builder.build({
      id: 'dep-43',
      releaseId: 'rel-43',
      requestedBy: 'platform',
      environment: 'production',
      network: 'mainnet',
      status: 'failed',
      currentStep: 'failed',
      approvedBy: 'release-manager',
      approvalRequestedAt: new Date('2018-08-31T08:00:00-05:00'),
      approvedAt: new Date('2018-08-31T08:05:00-05:00'),
      attemptCount: 2,
      gasLimit: '260000',
      gasPrice: '130',
      failureReason: 'rpc timeout',
      metadata: {
        approvalStatus: 'approved',
        nonceLeaseId: 'lease-43',
        reservedNonce: 15,
      },
    } as any);

    expect(plan).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'notify-approval-chain',
          required: false,
        }),
        expect.objectContaining({
          name: 'capture-retry-context',
          required: false,
          details: expect.objectContaining({
            attemptCount: 2,
            gasPrice: '130',
          }),
        }),
        expect.objectContaining({
          name: 'release-nonce-lease',
          details: expect.objectContaining({
            nonceLeaseId: 'lease-43',
            reservedNonce: 15,
          }),
        }),
      ]),
    );
  });
});
