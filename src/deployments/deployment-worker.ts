import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeploymentOrchestrator } from './deployment-orchestrator';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';

@Injectable()
export class DeploymentWorker {
  private readonly logger = new Logger(DeploymentWorker.name);

  constructor(
    private readonly deploymentService: DeploymentService,
    private readonly deploymentOrchestrator: DeploymentOrchestrator,
    private readonly configService: ConfigService,
  ) {}

  async drainPendingQueue(): Promise<number> {
    const concurrency = this.configService.get<number>('runtime.workerConcurrency') || 5;
    const queue = await this.deploymentService.listRequests({
      status: DeploymentStatus.Pending,
      includeFailures: true,
      limit: concurrency,
    });

    let processed = 0;

    for (const deployment of queue) {
      const accepted = await this.processDeployment(deployment);

      if (accepted) {
        processed += 1;
      }
    }

    return processed;
  }

  async processDeployment(
    deployment: Pick<DeploymentRequestEntity, 'id' | 'status'>,
  ): Promise<boolean> {
    if (deployment.status !== DeploymentStatus.Pending) {
      return false;
    }

    try {
      await this.deploymentOrchestrator.prepareForBroadcast(deployment.id);
      this.logger.log(`Prepared deployment ${deployment.id} for broadcast`);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown worker error';
      await this.deploymentOrchestrator.failDeployment(deployment.id, message);
      this.logger.warn(`Marked deployment ${deployment.id} as failed: ${message}`);
      return false;
    }
  }
}
