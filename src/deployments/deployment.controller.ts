import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { CreateDeploymentRequestDto } from './dto/create-deployment-request.dto';
import { DeploymentService } from './deployment.service';

@Controller('deployments')
export class DeploymentController {
  constructor(private readonly deploymentService: DeploymentService) {}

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
}
