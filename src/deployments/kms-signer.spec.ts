import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';
import { KmsSigner } from './kms-signer';

describe('KmsSigner', () => {
  it('chooses the production key for production deployments', async () => {
    const signer = new KmsSigner();

    await expect(
      signer.signDeployment({
        id: 'dep-99',
        contractName: 'TreasuryVault',
        environment: DeploymentEnvironment.Production,
        network: TargetNetwork.Mainnet,
      } as any, '0xabc'),
    ).resolves.toMatchObject({
      signerKeyId: 'alias/deployments-production',
      algorithm: 'ECDSA_SHA_256',
    });
  });

  it('returns a deterministic hash for the same deployment input', async () => {
    const signer = new KmsSigner();
    const deployment = {
      id: 'dep-100',
      contractName: 'TreasuryVault',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
    } as any;

    const first = await signer.signDeployment(deployment, '0xabc');
    const second = await signer.signDeployment(deployment, '0xabc');

    expect(first.txHash).toBe(second.txHash);
    expect(first.signedPayload).toContain('alias/deployments-staging');
  });

  it('uses the development alias outside staging and production', async () => {
    const signer = new KmsSigner();

    await expect(
      signer.signDeployment({
        id: 'dep-101',
        contractName: 'Factory',
        environment: DeploymentEnvironment.Development,
        network: TargetNetwork.Kovan,
      } as any, '0xdef'),
    ).resolves.toMatchObject({
      signerKeyId: 'alias/deployments-development',
    });
  });
});
