import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateDeploymentRequestDto } from './dto/create-deployment-request.dto';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { DeploymentStateMachine } from './deployment-state-machine';
import { GasPolicy } from './gas-policy';
import { KmsSigner } from './kms-signer';
import { NonceAllocator } from './nonce-allocator';
import { RedisDeploymentCoordinator } from './redis-deployment-coordinator';
import { RollbackPlanBuilder } from './rollback-plan';

@Injectable()
export class DeploymentService {
  private readonly stateMachine = new DeploymentStateMachine();

  constructor(
    @InjectRepository(DeploymentRequestEntity)
    private readonly deploymentRepository: Repository<DeploymentRequestEntity>,
    private readonly configService: ConfigService,
    private readonly gasPolicy: GasPolicy,
    private readonly kmsSigner: KmsSigner,
    private readonly nonceAllocator: NonceAllocator,
    private readonly deploymentCoordinator: RedisDeploymentCoordinator,
    private readonly rollbackPlanBuilder: RollbackPlanBuilder,
  ) {}

  async createRequest(request: CreateDeploymentRequestDto): Promise<DeploymentRequestEntity> {
    const gasBudget = this.gasPolicy.estimate(
      request.network,
      request.environment,
      request.constructorArgs,
    );
    const entity = this.deploymentRepository.create({
      ...request,
      status: DeploymentStatus.Pending,
      metadata: request.metadata || null,
      gasLimit: gasBudget.gasLimit,
      gasPrice: gasBudget.gasPrice,
    });

    return this.deploymentRepository.save(entity);
  }

  async getRequestById(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.deploymentRepository.findOne({ where: { id } });

    if (!deployment) {
      throw new NotFoundException(`Deployment ${id} was not found`);
    }

    return deployment;
  }

  async listRequests(): Promise<DeploymentRequestEntity[]> {
    return this.deploymentRepository.find({
      order: {
        createdAt: 'DESC',
      },
      take: 50,
    });
  }

  async markReady(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);
    const claimed = await this.deploymentCoordinator.claimBroadcastWindow(deployment);

    if (!claimed) {
      return this.markFailed(id, 'deployment already has an active broadcast worker');
    }
    const validating = this.stateMachine.transition(
      deployment,
      DeploymentStatus.Validating,
      'validate-manifest',
    );
    const ready = this.stateMachine.transition(
      validating,
      DeploymentStatus.Ready,
      'await-broadcast',
    );

    const lease = await this.nonceAllocator.reserve(
      deployment.id,
      deployment.requestedBy,
      deployment.network,
      45,
    );
    ready.metadata = {
      ...(ready.metadata || {}),
      nonceLeaseId: lease.id,
      reservedNonce: lease.nonce,
    };
    const signedTransaction = await this.kmsSigner.signDeployment(
      ready,
      deployment.requestedBy,
    );
    ready.signedTransactionHash = signedTransaction.txHash;
    ready.signerKeyId = signedTransaction.signerKeyId;
    ready.metadata = {
      ...(ready.metadata || {}),
      signerAlgorithm: signedTransaction.algorithm,
    };

    return this.deploymentRepository.save(ready);
  }

  async markFailed(id: string, failureReason: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);
    const failed = this.stateMachine.transition(
      deployment,
      DeploymentStatus.Failed,
      'record-failure',
      failureReason,
    );
    failed.rollbackPlan = this.rollbackPlanBuilder.build(deployment);

    await this.nonceAllocator.releaseByDeploymentId(deployment.id);
    await this.deploymentCoordinator.releaseBroadcastWindow(deployment.id);

    return this.deploymentRepository.save(failed);
  }

  async retryFailedDeployment(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);
    const maxAttempts = this.configService.get<number>('runtime.maxAttempts') || 4;

    if (!this.stateMachine.canRetry(deployment, maxAttempts)) {
      return deployment;
    }

    const retried = this.stateMachine.transition(
      deployment,
      DeploymentStatus.Pending,
      'queued',
    );

    return this.deploymentRepository.save(retried);
  }

  async updateMetadata(
    id: string,
    metadata: Record<string, unknown>,
  ): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);
    deployment.metadata = {
      ...(deployment.metadata || {}),
      ...metadata,
    };

    return this.deploymentRepository.save(deployment);
  }

  async transitionStatus(
    deployment: DeploymentRequestEntity,
    fromStatus: DeploymentStatus,
    toStatus: DeploymentStatus,
    step: string,
  ): Promise<DeploymentRequestEntity> {
    if (deployment.status !== fromStatus) {
      deployment.status = fromStatus;
    }

    const transitioned = this.stateMachine.transition(deployment, toStatus, step);

    return this.deploymentRepository.save(transitioned);
  }
}
