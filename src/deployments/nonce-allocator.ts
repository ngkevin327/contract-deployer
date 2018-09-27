import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import { TargetNetwork } from './dto/create-deployment-request.dto';
import { findNonceGap } from './nonce-gap';
import { NonceLeaseEntity } from './nonce-lease.entity';
import { NonceLeaseSummary, toNonceLeaseSummary } from './nonce-lease-summary';
import { buildNonceReservationWindow, NonceReservationWindow } from './nonce-reservation-window';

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
    await this.releaseExpiredLeases(walletAddress, network);

    const activeLeases = await this.listActiveLeases(walletAddress, network);
    const nextNonce = this.pickNextNonce(activeLeases)
      || await this.findStartingNonce(walletAddress, network);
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

  async releaseExpiredLeases(walletAddress: string, network: TargetNetwork): Promise<void> {
    await this.nonceLeaseRepository.update({
      walletAddress,
      network,
      released: false,
      expiresAt: LessThanOrEqual(new Date()),
    }, {
      released: true,
    });
  }

  async listRecentLeases(
    walletAddress?: string,
    network?: TargetNetwork,
    limit = 20,
  ): Promise<NonceLeaseSummary[]> {
    const leases = await this.nonceLeaseRepository.find({
      where: {
        ...(walletAddress ? { walletAddress } : {}),
        ...(network ? { network } : {}),
      },
      order: {
        createdAt: 'DESC',
      },
      take: Math.min(Math.max(limit, 1), 100),
    });

    return leases.map((lease) => toNonceLeaseSummary(lease));
  }

  async findLeaseByDeploymentId(deploymentId: string): Promise<NonceLeaseSummary | null> {
    const lease = await this.nonceLeaseRepository.findOne({
      where: { deploymentId },
      order: {
        createdAt: 'DESC',
      },
    });

    return lease ? toNonceLeaseSummary(lease) : null;
  }

  async describeReservationWindow(
    walletAddress: string,
    network: TargetNetwork,
    limit = 10,
  ): Promise<NonceReservationWindow> {
    const leases = await this.listRecentLeases(walletAddress, network, limit);

    return buildNonceReservationWindow(walletAddress, network, leases);
  }

  async findLatestActiveLease(
    walletAddress: string,
    network: TargetNetwork,
  ): Promise<NonceLeaseEntity | undefined> {
    return this.nonceLeaseRepository.findOne({
      where: {
        walletAddress,
        network,
        released: false,
        expiresAt: MoreThan(new Date()),
      },
      order: {
        nonce: 'DESC',
      },
    });
  }

  async listActiveLeases(
    walletAddress: string,
    network: TargetNetwork,
  ): Promise<NonceLeaseEntity[]> {
    return this.nonceLeaseRepository.find({
      where: {
        walletAddress,
        network,
        released: false,
        expiresAt: MoreThan(new Date()),
      },
      order: {
        nonce: 'ASC',
      },
    });
  }

  private async findStartingNonce(
    walletAddress: string,
    network: TargetNetwork,
  ): Promise<number> {
    const latestLease = await this.nonceLeaseRepository.findOne({
      where: {
        walletAddress,
        network,
      },
      order: {
        nonce: 'DESC',
      },
    });

    return latestLease ? latestLease.nonce + 1 : 0;
  }

  private pickNextNonce(activeLeases: NonceLeaseEntity[]): number | null {
    if (!activeLeases.length) {
      return null;
    }

    const gap = findNonceGap(activeLeases.map((lease) => lease.nonce));

    if (gap !== null) {
      return gap;
    }

    return activeLeases[activeLeases.length - 1].nonce + 1;
  }
}
