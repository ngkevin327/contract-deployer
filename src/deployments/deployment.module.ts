import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeploymentController } from './deployment.controller';
import { DeploymentRequestEntity } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';
import { GasPolicy } from './gas-policy';
import { NonceLeaseEntity } from './nonce-lease.entity';
import { NonceAllocator } from './nonce-allocator';
import { RedisDeploymentCoordinator } from './redis-deployment-coordinator';
import { KmsSigner } from './kms-signer';

@Module({
  imports: [TypeOrmModule.forFeature([DeploymentRequestEntity, NonceLeaseEntity])],
  controllers: [DeploymentController],
  providers: [DeploymentService, GasPolicy, NonceAllocator, RedisDeploymentCoordinator, KmsSigner],
  exports: [DeploymentService, RedisDeploymentCoordinator],
})
export class DeploymentModule {}
