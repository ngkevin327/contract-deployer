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
        signerAlgorithm: 'ECDSA_SHA_256',
      },
      signerKeyId: 'alias/deployments-production',
      signedTransactionHash: '0xabc',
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
          name: 'reconcile-signer-session',
          required: false,
          details: expect.objectContaining({
            signerKeyId: 'alias/deployments-production',
            signerAlgorithm: 'ECDSA_SHA_256',
            releaseId: 'rel-43',
            environment: 'production',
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

  it('omits signer cleanup when no signing session was created', () => {
    const builder = new RollbackPlanBuilder();

    const plan = builder.build({
      id: 'dep-44',
      releaseId: 'rel-44',
      requestedBy: 'platform',
      environment: 'staging',
      network: 'rinkeby',
      status: 'failed',
      currentStep: 'failed',
      metadata: {},
    } as any);

    expect(plan).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'reconcile-signer-session',
        }),
      ]),
    );
  });

  it('keeps signer reconciliation optional even for chain-submitted failures', () => {
    const builder = new RollbackPlanBuilder();

    const plan = builder.build({
      id: 'dep-45',
      releaseId: 'rel-45',
      requestedBy: 'platform',
      environment: 'staging',
      network: 'rinkeby',
      status: 'broadcasting',
      currentStep: 'submitted-to-network',
      signerKeyId: 'alias/deployments-staging',
      signedTransactionHash: '0x123',
      metadata: {
        signerAlgorithm: 'ECDSA_SHA_256',
        txHash: '0x123',
      },
    } as any);

    expect(plan).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'reconcile-signer-session',
          required: false,
        }),
        expect.objectContaining({
          name: 'clear-broadcast-snapshot',
          required: true,
        }),
      ]),
    );
  });
});
