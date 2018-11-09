import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeploymentOrchestrator } from './deployment-orchestrator';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { DeploymentService } from './deployment.service';
import { RecoveryCandidate, toRecoveryCandidate } from './recovery-candidate';
import {
  buildRecoveryCandidateSummary,
  RecoveryCandidateSummary,
} from './recovery-candidate-summary';
import { RedisDeploymentCoordinator } from './redis-deployment-coordinator';

interface RecoveryWindow {
  threshold: number;
  reason: string;
}

@Injectable()
export class StaleDeploymentRecovery {
  constructor(
    private readonly deploymentService: DeploymentService,
    private readonly deploymentOrchestrator: DeploymentOrchestrator,
    private readonly deploymentCoordinator: RedisDeploymentCoordinator,
    private readonly configService: ConfigService,
  ) {}

  async recover(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.deploymentService.getRequestById(id);

    if (![DeploymentStatus.Validating, DeploymentStatus.Ready, DeploymentStatus.Broadcasting].includes(deployment.status)) {
      return deployment;
    }

    const heartbeat = await this.deploymentCoordinator.readBroadcastHeartbeat(deployment.id);
    const snapshot = await this.deploymentCoordinator.snapshot(deployment.id);
    const recoveryWindow = this.getRecoveryWindow(deployment.status, snapshot.phase);

    if (heartbeat && (Date.now() - heartbeat) < recoveryWindow.threshold) {
      return deployment;
    }

    if (this.isClaimStillFresh(deployment.status, snapshot.phase, heartbeat, recoveryWindow.threshold)) {
      return deployment;
    }

    if (
      deployment.status === DeploymentStatus.Broadcasting &&
      snapshot.phase === 'confirmed' &&
      typeof snapshot.confirmedAt === 'number' &&
      (Date.now() - snapshot.confirmedAt) < recoveryWindow.threshold
    ) {
      return deployment;
    }

    if (
      deployment.status === DeploymentStatus.Broadcasting &&
      snapshot.phase === 'broadcasting' &&
      typeof snapshot.broadcastedAt === 'number' &&
      (Date.now() - snapshot.broadcastedAt) < recoveryWindow.threshold
    ) {
      return deployment;
    }

    await this.deploymentCoordinator.releaseBroadcastWindow(deployment.id);
    return this.deploymentOrchestrator.failDeployment(
      deployment.id,
      `stale ${deployment.status} ${recoveryWindow.reason} exceeded ${recoveryWindow.threshold}ms recovery threshold`,
    );
  }

  async recoverMany(ids: string[]): Promise<DeploymentRequestEntity[]> {
    const recovered: DeploymentRequestEntity[] = [];

    for (const id of ids) {
      recovered.push(await this.recover(id));
    }

    return recovered;
  }

  async listCandidates(limit = 25): Promise<RecoveryCandidate[]> {
    const active = await this.deploymentService.listRequests({
      includeFailures: true,
      limit,
    });
    const candidates: RecoveryCandidate[] = [];

    for (const deployment of active) {
      if (![DeploymentStatus.Validating, DeploymentStatus.Ready, DeploymentStatus.Broadcasting].includes(deployment.status)) {
        continue;
      }

      const heartbeat = await this.deploymentCoordinator.readBroadcastHeartbeat(deployment.id);
      const snapshot = await this.deploymentCoordinator.snapshot(deployment.id);
      const recoveryWindow = this.getRecoveryWindow(deployment.status, snapshot.phase);

      candidates.push(
        toRecoveryCandidate(
          deployment,
          heartbeat,
          snapshot,
          recoveryWindow.threshold,
        ),
      );
    }

    return candidates;
  }

  async summarizeCandidates(limit = 25): Promise<RecoveryCandidateSummary> {
    const candidates = await this.listCandidates(limit);

    return buildRecoveryCandidateSummary(candidates);
  }

  private getRecoveryWindow(
    status: DeploymentStatus,
    phase?: string,
  ): RecoveryWindow {
    if (status === DeploymentStatus.Validating) {
      return {
        threshold: this.configService.get<number>('runtime.staleValidationThresholdMs') || 60000,
        reason: 'validation heartbeat',
      };
    }

    if (status === DeploymentStatus.Broadcasting) {
      const threshold = this.configService.get<number>('runtime.staleBroadcastThresholdMs') || 180000;

      return {
        threshold,
        reason: phase === 'confirmed' ? 'confirmation snapshot' : 'broadcast heartbeat',
      };
    }

    return {
      threshold: this.configService.get<number>('runtime.staleReadyThresholdMs') || 90000,
      reason: phase === 'claimed' ? 'claim heartbeat' : 'ready heartbeat',
    };
  }

  private isClaimStillFresh(
    status: DeploymentStatus,
    phase: string | undefined,
    heartbeat: number | null,
    threshold: number,
  ): boolean {
    if (status !== DeploymentStatus.Ready || phase !== 'claimed') {
      return false;
    }

    if (typeof heartbeat === 'number') {
      return (Date.now() - heartbeat) < threshold;
    }

    return true;
  }
}
