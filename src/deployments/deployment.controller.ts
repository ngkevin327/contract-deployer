import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CreateDeploymentRequestDto } from './dto/create-deployment-request.dto';
import { DeploymentOrchestrator } from './deployment-orchestrator';
import { DeploymentService } from './deployment.service';

@Controller('deployments')
export class DeploymentController {
  constructor(
    private readonly deploymentService: DeploymentService,
    private readonly deploymentOrchestrator: DeploymentOrchestrator,
  ) {}

  @Post()
  create(@Body() request: CreateDeploymentRequestDto) {
    return this.deploymentService.createRequest(request);
  }

  @Get(':id')
  getById(@Param('id') id: string) {
    return this.deploymentService.getRequestById(id);
  }

  @Get()
  list() {
    return this.deploymentService.listRequests();
  }

  @Post(':id/approve/:approvedBy')
  approve(@Param('id') id: string, @Param('approvedBy') approvedBy: string) {
    return this.deploymentService.approveRequest(id, approvedBy);
  }

  @Post(':id/prepare')
  prepare(@Param('id') id: string) {
    return this.deploymentOrchestrator.prepareForBroadcast(id);
  }
}
