import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TargetNetwork } from './dto/create-deployment-request.dto';
import { NonceLeaseEntity } from './nonce-lease.entity';

@Injectable()
export class NonceAllocator {
  constructor(
    @InjectRepository(NonceLeaseEntity)
    private readonly nonceLeaseRepository: Repository<NonceLeaseEntity>,
  ) {}

  async reserve(
    deploymentId: string,
    walletAddress: string,
    network: TargetNetwork,
    leaseSeconds: number,
  ): Promise<NonceLeaseEntity> {
    const activeLease = await this.nonceLeaseRepository.findOne({
      where: {
        walletAddress,
        network,
        released: false,
      },
      order: {
        nonce: 'DESC',
      },
    });
    const nextNonce = activeLease ? activeLease.nonce + 1 : 0;
    const expiresAt = new Date(Date.now() + (leaseSeconds * 1000));
    const lease = this.nonceLeaseRepository.create({
      deploymentId,
      walletAddress,
      network,
      nonce: nextNonce,
      expiresAt,
      released: false,
    });

    return this.nonceLeaseRepository.save(lease);
  }

  async release(leaseId: string): Promise<void> {
    await this.nonceLeaseRepository.update({ id: leaseId }, { released: true });
  }

  async releaseByDeploymentId(deploymentId: string): Promise<void> {
    await this.nonceLeaseRepository.update({ deploymentId, released: false }, { released: true });
  }
}
