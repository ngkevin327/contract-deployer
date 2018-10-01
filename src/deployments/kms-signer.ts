import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { DeploymentRequestEntity } from './deployment-request.entity';
import { TargetNetwork } from './dto/create-deployment-request.dto';

export interface SignedDeploymentTransaction {
  txHash: string;
  signerKeyId: string;
  signedPayload: string;
  algorithm: 'ECDSA_SHA_256';
  digestInput: string;
  digestFingerprint: string;
  signingIntent: string;
}

@Injectable()
export class KmsSigner {
  async signDeployment(
    deployment: DeploymentRequestEntity,
    walletAddress: string,
  ): Promise<SignedDeploymentTransaction> {
    const signerKeyId = this.resolveKeyId(deployment);
    const digestInput = this.buildDigestInput(deployment, walletAddress, signerKeyId);
    const digest = createHash('sha256')
      .update(digestInput)
      .digest('hex');

    return {
      txHash: `0x${digest.slice(0, 64)}`,
      signerKeyId,
      signedPayload: `kms:${signerKeyId}:${deployment.network}:${digest}`,
      algorithm: 'ECDSA_SHA_256',
      digestInput,
      digestFingerprint: digest.slice(0, 12),
      signingIntent: `${deployment.environment}:${deployment.network}:${deployment.contractName}`,
    };
  }

  private resolveKeyId(deployment: DeploymentRequestEntity): string {
    const networkTier = this.resolveNetworkTier(deployment.network);

    if (deployment.environment === 'production') {
      return process.env.KMS_PRODUCTION_KEY_ID || `alias/deployments-production-${networkTier}`;
    }

    if (deployment.environment === 'staging') {
      return process.env.KMS_STAGING_KEY_ID || `alias/deployments-staging-${networkTier}`;
    }

    return process.env.KMS_DEVELOPMENT_KEY_ID || `alias/deployments-development-${networkTier}`;
  }

  private buildDigestInput(
    deployment: DeploymentRequestEntity,
    walletAddress: string,
    signerKeyId: string,
  ): string {
    return JSON.stringify({
      deploymentId: deployment.id,
      releaseId: deployment.releaseId || 'unknown-release',
      contractName: deployment.contractName,
      environment: deployment.environment,
      network: deployment.network,
      walletAddress,
      signerKeyId,
      gasLimit: deployment.gasLimit || '0',
      gasPrice: deployment.gasPrice || '0',
      constructorArgKeys: Object.keys(deployment.constructorArgs || {}).sort(),
    });
  }

  private resolveNetworkTier(network: TargetNetwork): 'mainnet' | 'testnet' {
    return network === TargetNetwork.Mainnet ? 'mainnet' : 'testnet';
  }
}
