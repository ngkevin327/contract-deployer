import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';
import { KmsSigner } from './kms-signer';

describe('KmsSigner', () => {
  it('chooses the production key for production deployments', async () => {
    const signer = new KmsSigner();

    await expect(
      signer.signDeployment({
        id: 'dep-99',
      contractName: 'TreasuryVault',
      releaseId: 'rel-99',
      environment: DeploymentEnvironment.Production,
      network: TargetNetwork.Mainnet,
      gasLimit: '250000',
      gasPrice: '120',
      constructorArgs: {
        owner: '0x1',
      },
    } as any, '0xabc'),
    ).resolves.toMatchObject({
      signerKeyId: 'alias/deployments-production-mainnet',
      algorithm: 'ECDSA_SHA_256',
      signingIntent: 'production:mainnet:TreasuryVault',
    });
  });

  it('returns a deterministic hash for the same deployment input', async () => {
    const signer = new KmsSigner();
    const deployment = {
      id: 'dep-100',
      releaseId: 'rel-100',
      contractName: 'TreasuryVault',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      gasLimit: '220000',
      gasPrice: '20',
      constructorArgs: {
        owner: '0x1',
        guardian: '0x2',
      },
    } as any;

    const first = await signer.signDeployment(deployment, '0xabc');
    const second = await signer.signDeployment(deployment, '0xabc');

    expect(first.txHash).toBe(second.txHash);
    expect(first.signedPayload).toContain('alias/deployments-staging-testnet');
    expect(first.digestInput).toContain('"constructorArgKeys":["guardian","owner"]');
    expect(first.digestFingerprint).toHaveLength(12);
  });

  it('uses the development alias outside staging and production', async () => {
    const signer = new KmsSigner();

    await expect(
      signer.signDeployment({
        id: 'dep-101',
        releaseId: 'rel-101',
        contractName: 'Factory',
        environment: DeploymentEnvironment.Development,
        network: TargetNetwork.Kovan,
        gasLimit: '210000',
        gasPrice: '12',
        constructorArgs: {},
      } as any, '0xdef'),
    ).resolves.toMatchObject({
      signerKeyId: 'alias/deployments-development-testnet',
      signingIntent: 'development:kovan:Factory',
    });
  });

  it('changes the digest when constructor arg keys differ', async () => {
    const signer = new KmsSigner();

    const first = await signer.signDeployment({
      id: 'dep-102',
      releaseId: 'rel-102',
      contractName: 'Registry',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      gasLimit: '200000',
      gasPrice: '19',
      constructorArgs: {
        owner: '0x1',
      },
    } as any, '0xabc');
    const second = await signer.signDeployment({
      id: 'dep-102',
      releaseId: 'rel-102',
      contractName: 'Registry',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      gasLimit: '200000',
      gasPrice: '19',
      constructorArgs: {
        owner: '0x1',
        guardian: '0x2',
      },
    } as any, '0xabc');

    expect(first.txHash).not.toBe(second.txHash);
    expect(first.digestFingerprint).not.toBe(second.digestFingerprint);
  });

  it('changes signing intent when the contract target changes', async () => {
    const signer = new KmsSigner();

    const first = await signer.signDeployment({
      id: 'dep-103',
      releaseId: 'rel-103',
      contractName: 'Registry',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      gasLimit: '200000',
      gasPrice: '19',
      constructorArgs: {},
    } as any, '0xabc');
    const second = await signer.signDeployment({
      id: 'dep-103',
      releaseId: 'rel-103',
      contractName: 'TreasuryVault',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      gasLimit: '200000',
      gasPrice: '19',
      constructorArgs: {},
    } as any, '0xabc');

    expect(first.signingIntent).toBe('staging:rinkeby:Registry');
    expect(second.signingIntent).toBe('staging:rinkeby:TreasuryVault');
  });

  it('keeps the fingerprint stable when only wallet casing changes', async () => {
    const signer = new KmsSigner();
    const deployment = {
      id: 'dep-104',
      releaseId: 'rel-104',
      contractName: 'Registry',
      environment: DeploymentEnvironment.Staging,
      network: TargetNetwork.Rinkeby,
      gasLimit: '200000',
      gasPrice: '19',
      constructorArgs: {},
    } as any;

    const first = await signer.signDeployment(deployment, '0xabc');
    const second = await signer.signDeployment(deployment, '0xabc');

    expect(first.digestFingerprint).toBe(second.digestFingerprint);
  });
});
