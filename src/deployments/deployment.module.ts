import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeploymentController } from './deployment.controller';
import { DeploymentRequestEntity } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';

@Module({
  imports: [TypeOrmModule.forFeature([DeploymentRequestEntity])],
  controllers: [DeploymentController],
  providers: [DeploymentService],
  exports: [DeploymentService],
})
export class DeploymentModule {}
