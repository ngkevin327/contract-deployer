import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeploymentController } from './deployment.controller';
import { DeploymentOrchestrator } from './deployment-orchestrator';
import { DeploymentRequestEntity } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';
import { GasPolicy } from './gas-policy';
import { NonceLeaseEntity } from './nonce-lease.entity';
import { NonceAllocator } from './nonce-allocator';
import { RedisDeploymentCoordinator } from './redis-deployment-coordinator';
import { KmsSigner } from './kms-signer';
import { RollbackPlanBuilder } from './rollback-plan';

@Module({
  imports: [TypeOrmModule.forFeature([DeploymentRequestEntity, NonceLeaseEntity])],
  controllers: [DeploymentController],
  providers: [
    DeploymentService,
    DeploymentOrchestrator,
    GasPolicy,
    NonceAllocator,
    RedisDeploymentCoordinator,
    KmsSigner,
    RollbackPlanBuilder,
  ],
  exports: [DeploymentService, RedisDeploymentCoordinator],
})
export class DeploymentModule {}
