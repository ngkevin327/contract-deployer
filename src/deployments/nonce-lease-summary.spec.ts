import { TargetNetwork } from './dto/create-deployment-request.dto';
import { toNonceLeaseSummary } from './nonce-lease-summary';

describe('toNonceLeaseSummary', () => {
  it('derives age and expiry deltas from lease timestamps', () => {
    const summary = toNonceLeaseSummary(
      {
        id: 'lease-1',
        deploymentId: 'dep-1',
        network: TargetNetwork.Rinkeby,
        walletAddress: '0xabc',
        nonce: 12,
        expiresAt: new Date('2018-09-11T10:00:30-05:00'),
        createdAt: new Date('2018-09-11T09:59:15-05:00'),
        released: false,
      } as any,
      new Date('2018-09-11T10:00:00-05:00'),
    );

    expect(summary).toEqual(
      expect.objectContaining({
        id: 'lease-1',
        ageSeconds: 45,
        expiresInSeconds: 30,
      }),
    );
  });

  it('preserves release state for historical leases', () => {
    const summary = toNonceLeaseSummary(
      {
        id: 'lease-2',
        deploymentId: 'dep-2',
        network: TargetNetwork.Mainnet,
        walletAddress: '0xdef',
        nonce: 7,
        expiresAt: new Date('2018-09-11T10:05:00-05:00'),
        createdAt: new Date('2018-09-11T10:00:00-05:00'),
        released: true,
      } as any,
      new Date('2018-09-11T10:04:00-05:00'),
    );

    expect(summary).toEqual(
      expect.objectContaining({
        released: true,
        expiresInSeconds: 60,
      }),
    );
  });
});
