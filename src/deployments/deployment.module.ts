import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeploymentController } from './deployment.controller';
import { DeploymentRequestEntity } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';
import { GasPolicy } from './gas-policy';

@Module({
  imports: [TypeOrmModule.forFeature([DeploymentRequestEntity])],
  controllers: [DeploymentController],
  providers: [DeploymentService, GasPolicy],
  exports: [DeploymentService],
})
export class DeploymentModule {}
