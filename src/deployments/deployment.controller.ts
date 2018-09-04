import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { CreateDeploymentRequestDto } from './dto/create-deployment-request.dto';
import { ListDeploymentsQuery } from './dto/list-deployments-query.dto';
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
  list(@Query() query: ListDeploymentsQuery) {
    const includeFailures =
      query.includeFailures === true ||
      String(query.includeFailures).toLowerCase() === 'true';

    return this.deploymentService.listRequests({
      ...query,
      includeFailures,
      limit:
        typeof query.limit === 'string'
          ? Number(query.limit)
          : query.limit,
    });
  }

  @Post(':id/approve/:approvedBy')
  approve(
    @Param('id') id: string,
    @Param('approvedBy') approvedBy: string,
    @Body('overrideReason') overrideReason?: string,
  ) {
    return this.deploymentService.approveRequest(id, approvedBy, overrideReason);
  }

  @Post(':id/prepare')
  prepare(@Param('id') id: string) {
    return this.deploymentOrchestrator.prepareForBroadcast(id);
  }
}
