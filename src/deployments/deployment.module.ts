import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeploymentController } from './deployment.controller';
import { DeploymentAuditEntity } from './deployment-audit.entity';
import { DeploymentAuditService } from './deployment-audit.service';
import { DeploymentOrchestrator } from './deployment-orchestrator';
import { DeploymentRequestEntity } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';
import { DeploymentWorker } from './deployment-worker';
import { GasPolicy } from './gas-policy';
import { NonceLeaseEntity } from './nonce-lease.entity';
import { NonceAllocator } from './nonce-allocator';
import { RedisDeploymentCoordinator } from './redis-deployment-coordinator';
import { KmsSigner } from './kms-signer';
import { RollbackPlanBuilder } from './rollback-plan';
import { StaleDeploymentRecovery } from './stale-deployment-recovery';

@Module({
  imports: [TypeOrmModule.forFeature([DeploymentRequestEntity, NonceLeaseEntity, DeploymentAuditEntity])],
  controllers: [DeploymentController],
  providers: [
    DeploymentService,
    DeploymentWorker,
    DeploymentAuditService,
    DeploymentOrchestrator,
    GasPolicy,
    NonceAllocator,
    RedisDeploymentCoordinator,
    KmsSigner,
    RollbackPlanBuilder,
    StaleDeploymentRecovery,
  ],
  exports: [
    DeploymentService,
    DeploymentAuditService,
    RedisDeploymentCoordinator,
    StaleDeploymentRecovery,
  ],
})
export class DeploymentModule {}
