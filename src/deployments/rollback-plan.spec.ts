import { RollbackPlanBuilder } from './rollback-plan';

describe('RollbackPlanBuilder', () => {
  it('includes chain finality waits for signed transactions', () => {
    const builder = new RollbackPlanBuilder();

    expect(
      builder.build({
        id: 'dep-40',
        releaseId: 'rel-40',
        requestedBy: 'platform',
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
});
