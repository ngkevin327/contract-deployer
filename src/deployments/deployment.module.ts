import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeploymentController } from './deployment.controller';
import { DeploymentRequestEntity } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';
import { GasPolicy } from './gas-policy';
import { NonceLeaseEntity } from './nonce-lease.entity';
import { NonceAllocator } from './nonce-allocator';

@Module({
  imports: [TypeOrmModule.forFeature([DeploymentRequestEntity, NonceLeaseEntity])],
  controllers: [DeploymentController],
  providers: [DeploymentService, GasPolicy, NonceAllocator],
  exports: [DeploymentService],
})
export class DeploymentModule {}
