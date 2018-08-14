import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface SignedDeploymentTransaction {
  txHash: string;
  signerKeyId: string;
  signedPayload: string;
  algorithm: 'ECDSA_SHA_256';
}

@Injectable()
export class KmsSigner {
  async signDeployment(
    deployment: DeploymentRequestEntity,
    walletAddress: string,
  ): Promise<SignedDeploymentTransaction> {
    const signerKeyId = this.resolveKeyId(deployment);
    const digest = createHash('sha256')
      .update(deployment.id)
      .update(deployment.contractName)
      .update(walletAddress)
      .digest('hex');

    return {
      txHash: `0x${digest.slice(0, 64)}`,
      signerKeyId,
      signedPayload: `kms:${signerKeyId}:${digest}`,
      algorithm: 'ECDSA_SHA_256',
    };
  }

  private resolveKeyId(deployment: DeploymentRequestEntity): string {
    if (deployment.environment === 'production') {
      return process.env.KMS_PRODUCTION_KEY_ID || 'alias/deployments-production';
    }

    if (deployment.environment === 'staging') {
      return process.env.KMS_STAGING_KEY_ID || 'alias/deployments-staging';
    }

    return process.env.KMS_DEVELOPMENT_KEY_ID || 'alias/deployments-development';
  }
}
