import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeploymentOrchestrator } from './deployment-orchestrator';
import { DeploymentEnvironment } from './dto/create-deployment-request.dto';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';
import { createWorkerDrainReport, WorkerDrainReport } from './worker-drain-report';

@Injectable()
export class DeploymentWorker {
  private readonly logger = new Logger(DeploymentWorker.name);
  private activeDeploymentIds = new Set<string>();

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

  async inspectDrainQueue(): Promise<WorkerDrainReport> {
    const concurrency = this.configService.get<number>('runtime.workerConcurrency') || 5;
    const queue = await this.deploymentService.listRequests({
      status: DeploymentStatus.Pending,
      includeFailures: true,
      limit: concurrency,
    });
    const processedIds: string[] = [];
    const deferredIds: string[] = [];
    const skippedIds: string[] = [];

    for (const deployment of queue) {
      if (deployment.status !== DeploymentStatus.Pending) {
        skippedIds.push(deployment.id);
        continue;
      }

      if (await this.shouldDeferForApproval(deployment.id)) {
        deferredIds.push(deployment.id);
        continue;
      }

      processedIds.push(deployment.id);
    }

    return createWorkerDrainReport(queue.length, processedIds, deferredIds, skippedIds);
  }

  async processDeployment(
    deployment: Pick<DeploymentRequestEntity, 'id' | 'status'>,
  ): Promise<boolean> {
    if (deployment.status !== DeploymentStatus.Pending) {
      return false;
    }

    if (this.activeDeploymentIds.has(deployment.id)) {
      this.logger.warn(`Skipping duplicate worker attempt for deployment ${deployment.id}`);
      return false;
    }

    this.activeDeploymentIds.add(deployment.id);

    try {
      if (await this.shouldDeferForApproval(deployment.id)) {
        this.logger.log(`Deferred deployment ${deployment.id} until manual approval is complete`);
        return false;
      }

      await this.runWithRetry(deployment.id);
      this.logger.log(`Prepared deployment ${deployment.id} for broadcast`);
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown worker error';
      await this.deploymentOrchestrator.failDeployment(deployment.id, message);
      this.logger.warn(`Marked deployment ${deployment.id} as failed: ${message}`);
      return false;
    } finally {
      this.activeDeploymentIds.delete(deployment.id);
    }
  }

  private async runWithRetry(deploymentId: string): Promise<void> {
    const retryLimit = this.configService.get<number>('runtime.workerRetryLimit') || 3;
    const retryDelayMs = this.configService.get<number>('runtime.workerRetryDelayMs') || 2500;

    for (let attempt = 1; attempt <= retryLimit; attempt += 1) {
      try {
        await this.deploymentOrchestrator.prepareForBroadcast(deploymentId);
        return;
      } catch (error) {
        if (attempt === retryLimit) {
          throw error;
        }

        const message = error instanceof Error ? error.message : 'unknown worker retry failure';
        this.logger.warn(
          `Retrying deployment ${deploymentId} after prepare failure on attempt ${attempt}: ${message}`,
        );
        await this.wait(retryDelayMs * attempt);
      }
    }
  }

  private async shouldDeferForApproval(deploymentId: string): Promise<boolean> {
    const deployment = await this.deploymentService.getRequestById(deploymentId);

    if (!this.requiresManualApproval(deployment.environment)) {
      return false;
    }

    if (deployment.approvedAt) {
      return false;
    }

    if (deployment.approvalExpiresAt && deployment.approvalExpiresAt.getTime() <= Date.now()) {
      return false;
    }

    return true;
  }

  private requiresManualApproval(environment: DeploymentEnvironment): boolean {
    if (environment === DeploymentEnvironment.Production) {
      return true;
    }

    return environment === DeploymentEnvironment.Staging;
  }

  private wait(delayMs: number): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, delayMs);
    });
  }
}
