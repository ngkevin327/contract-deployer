import { ApprovalQueueEntry, toApprovalQueueEntry } from './approval-queue-entry';
import { buildExpiredApprovalMetadata, isApprovalExpired } from './approval-status';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateDeploymentRequestDto } from './dto/create-deployment-request.dto';
import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';
import { ListDeploymentsQuery } from './dto/list-deployments-query.dto';
import { buildDeploymentHealth, DeploymentHealth } from './deployment-health';
import {
  DeploymentApprovalSnapshot,
  toDeploymentApprovalSnapshot,
} from './deployment-approval-snapshot';
import {
  buildDeploymentApprovalOverview,
  DeploymentApprovalOverview,
} from './deployment-approval-overview';
import { buildApprovalWaitSummary, ApprovalWaitSummary } from './approval-wait-summary';
import { classifyDeploymentFailure } from './deployment-failure-classifier';
import { buildDeploymentFailureRollup, DeploymentFailureRollup } from './deployment-failure-rollup';
import { DeploymentRetryReview, toDeploymentRetryReview } from './deployment-retry-review';
import { DeploymentSummary, toDeploymentSummary } from './deployment-summary';
import { buildDeploymentStatusRollup, DeploymentStatusRollup } from './deployment-status-rollup';
import { buildDeploymentSignerSummary, DeploymentSignerSummary } from './deployment-signer-summary';
import { buildDeploymentDigestCoverage, DeploymentDigestCoverage } from './deployment-digest-coverage';
import { buildEnvironmentActivitySummary, EnvironmentActivitySummary } from './environment-activity-summary';
import { buildNetworkActivitySummary, NetworkActivitySummary } from './network-activity-summary';
import { buildRequesterActivitySummary, RequesterActivitySummary } from './requester-activity-summary';
import { buildReleaseActivitySummary, ReleaseActivitySummary } from './release-activity-summary';
import {
  buildRollbackReadinessSummary,
  RollbackReadinessSummary,
} from './rollback-readiness-summary';
import { buildRetryPressureSummary, RetryPressureSummary } from './retry-pressure-summary';
import { buildBroadcastLatencySummary, BroadcastLatencySummary } from './broadcast-latency-summary';
import {
  buildConfirmationLatencySummary,
  ConfirmationLatencySummary,
} from './confirmation-latency-summary';
import {
  buildCompletionSignalSummary,
  CompletionSignalSummary,
} from './completion-signal-summary';
import {
  buildCompletionWindowSummary,
  CompletionWindowSummary,
} from './completion-window-summary';
import {
  ApprovalExpirySummary,
  buildApprovalExpirySummary,
} from './approval-expiry-summary';
import {
  buildRollbackDebtSummary,
  RollbackDebtSummary,
} from './rollback-debt-summary';
import {
  buildRetryExhaustionSummary,
  RetryExhaustionSummary,
} from './retry-exhaustion-summary';
import {
  buildReleaseCollisionSummary,
  ReleaseCollisionSummary,
} from './release-collision-summary';
import {
  buildSignerDriftSummary,
  SignerDriftSummary,
} from './signer-drift-summary';
import {
  BroadcastBacklogSummary,
  buildBroadcastBacklogSummary,
} from './broadcast-backlog-summary';
import {
  buildQueueSaturationSummary,
  QueueSaturationSummary,
} from './queue-saturation-summary';
import {
  buildFinalityLagSummary,
  FinalityLagSummary,
} from './finality-lag-summary';
import {
  buildGasVarianceSummary,
  GasVarianceSummary,
} from './gas-variance-summary';
import {
  buildNonceGapSummary,
  NonceGapSummary,
} from './nonce-gap-summary';
import {
  buildSigningLatencySummary,
  SigningLatencySummary,
} from './signing-latency-summary';
import {
  ApprovalHandoffSummary,
  buildApprovalHandoffSummary,
} from './approval-handoff-summary';
import {
  buildManifestDriftSummary,
  ManifestDriftSummary,
} from './manifest-drift-summary';
import {
  buildRollbackTimingSummary,
  RollbackTimingSummary,
} from './rollback-timing-summary';
import {
  buildDeploymentThroughputSummary,
  DeploymentThroughputSummary,
} from './deployment-throughput-summary';
import {
  AuditCoverageSummary,
  buildAuditCoverageSummary,
} from './audit-coverage-summary';
import {
  buildReleaseCadenceSummary,
  ReleaseCadenceSummary,
} from './release-cadence-summary';
import {
  buildReleaseReadinessSummary,
  ReleaseReadinessSummary,
} from './release-readiness-summary';
import {
  ApprovalOverrideSummary,
  buildApprovalOverrideSummary,
} from './approval-override-summary';
import {
  buildFailureRecoverySummary,
  FailureRecoverySummary,
} from './failure-recovery-summary';
import {
  buildFailureEscalationSummary,
  FailureEscalationSummary,
} from './failure-escalation-summary';
import {
  buildValidationDriftSummary,
  ValidationDriftSummary,
} from './validation-drift-summary';
import {
  buildWorkerCapacitySummary,
  WorkerCapacitySummary,
} from './worker-capacity-summary';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';
import { filterDeployments } from './deployment-list-filter';
import { DeploymentStateMachine } from './deployment-state-machine';
import { GasPolicy } from './gas-policy';
import { KmsSigner } from './kms-signer';
import { NonceAllocator } from './nonce-allocator';
import { buildDeploymentNoncePressure, DeploymentNoncePressure } from './deployment-nonce-pressure';
import { NonceLeaseSummary } from './nonce-lease-summary';
import { RedisDeploymentCoordinator } from './redis-deployment-coordinator';
import { RollbackPlanBuilder } from './rollback-plan';
import { summarizeRollbackPlan } from './rollback-plan-summary';

interface EnvironmentPolicy {
  allowMainnet: boolean;
  requireManualApproval: boolean;
  rollbackOnFailure: boolean;
  auditBroadcasts: boolean;
  allowConcurrentDeployments: boolean;
  approvalWindowMinutes?: number;
}

@Injectable()
export class DeploymentService {
  private readonly stateMachine = new DeploymentStateMachine();

  constructor(
    @InjectRepository(DeploymentRequestEntity)
    private readonly deploymentRepository: Repository<DeploymentRequestEntity>,
    private readonly configService: ConfigService,
    private readonly gasPolicy: GasPolicy,
    private readonly kmsSigner: KmsSigner,
    private readonly nonceAllocator: NonceAllocator,
    private readonly deploymentCoordinator: RedisDeploymentCoordinator,
    private readonly rollbackPlanBuilder: RollbackPlanBuilder,
  ) {}

  async createRequest(request: CreateDeploymentRequestDto): Promise<DeploymentRequestEntity> {
    this.assertNetworkAllowed(request.environment, request.network);

    const gasBudget = this.gasPolicy.estimate(
      request.network,
      request.environment,
      request.constructorArgs,
      request.gasOverrides,
    );
    const now = new Date();
    const needsApproval = this.requiresManualApproval(request.environment);
    const approvalWindowMinutes = this.getApprovalWindowMinutes(request.environment);
    const entity = this.deploymentRepository.create({
      ...request,
      status: DeploymentStatus.Pending,
      metadata: {
        ...(request.metadata || {}),
        approvalStatus: needsApproval ? 'pending' : 'not-required',
        gasOverridesApplied: Boolean(request.gasOverrides),
        gasBudgetSource: gasBudget.source,
        requestedGasLimit:
          request.gasOverrides && request.gasOverrides.gasLimit
            ? request.gasOverrides.gasLimit
            : null,
        requestedGasPrice:
          request.gasOverrides && request.gasOverrides.gasPrice
            ? request.gasOverrides.gasPrice
            : null,
      },
      gasLimit: gasBudget.gasLimit,
      gasPrice: gasBudget.gasPrice,
      approvalRequestedAt: needsApproval ? now : null,
      approvalExpiresAt: needsApproval
        ? new Date(now.getTime() + approvalWindowMinutes * 60000)
        : null,
      approvedAt: null,
      approvedBy: null,
      approvalOverrideReason: null,
    });

    return this.deploymentRepository.save(entity);
  }

  async getRequestById(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.deploymentRepository.findOne({ where: { id } });

    if (!deployment) {
      throw new NotFoundException(`Deployment ${id} was not found`);
    }

    return deployment;
  }

  async listRequests(query: ListDeploymentsQuery = {}): Promise<DeploymentRequestEntity[]> {
    const take = this.normalizeListLimit(query.limit);
    const where: Partial<DeploymentRequestEntity> = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.environment) {
      where.environment = query.environment;
    }

    if (query.network) {
      where.network = query.network;
    }

    if (query.requestedBy) {
      where.requestedBy = query.requestedBy;
    }

    if (query.releaseId) {
      where.releaseId = query.releaseId;
    }

    if (query.contractName) {
      where.contractName = query.contractName;
    }

    const deployments = await this.deploymentRepository.find({
      where,
      order: {
        createdAt: 'DESC',
      },
      take,
    });

    return filterDeployments(deployments, query);
  }

  async listSummaries(query: ListDeploymentsQuery = {}): Promise<DeploymentSummary[]> {
    const deployments = await this.listRequests(query);

    return deployments.map((deployment) => toDeploymentSummary(deployment));
  }

  async getStatusRollup(query: ListDeploymentsQuery = {}): Promise<DeploymentStatusRollup> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildDeploymentStatusRollup(deployments);
  }

  async getFailureRollup(query: ListDeploymentsQuery = {}): Promise<DeploymentFailureRollup> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildDeploymentFailureRollup(deployments);
  }

  async getApprovalOverview(query: ListDeploymentsQuery = {}): Promise<DeploymentApprovalOverview> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildDeploymentApprovalOverview(deployments);
  }

  async getApprovalWaitSummary(query: ListDeploymentsQuery = {}): Promise<ApprovalWaitSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildApprovalWaitSummary(deployments);
  }

  async getNoncePressure(query: ListDeploymentsQuery = {}): Promise<DeploymentNoncePressure> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildDeploymentNoncePressure(deployments);
  }

  async getSignerSummary(query: ListDeploymentsQuery = {}): Promise<DeploymentSignerSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildDeploymentSignerSummary(deployments);
  }

  async getDigestCoverage(query: ListDeploymentsQuery = {}): Promise<DeploymentDigestCoverage> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildDeploymentDigestCoverage(deployments);
  }

  async getReleaseActivitySummary(query: ListDeploymentsQuery = {}): Promise<ReleaseActivitySummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildReleaseActivitySummary(deployments);
  }

  async getEnvironmentActivitySummary(
    query: ListDeploymentsQuery = {},
  ): Promise<EnvironmentActivitySummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildEnvironmentActivitySummary(deployments);
  }

  async getNetworkActivitySummary(query: ListDeploymentsQuery = {}): Promise<NetworkActivitySummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildNetworkActivitySummary(deployments);
  }

  async getRequesterActivitySummary(
    query: ListDeploymentsQuery = {},
  ): Promise<RequesterActivitySummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildRequesterActivitySummary(deployments);
  }

  async getRetryPressureSummary(query: ListDeploymentsQuery = {}): Promise<RetryPressureSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildRetryPressureSummary(deployments);
  }

  async getRollbackReadinessSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<RollbackReadinessSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildRollbackReadinessSummary(deployments);
  }

  async getBroadcastLatencySummary(
    query: ListDeploymentsQuery = {},
  ): Promise<BroadcastLatencySummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildBroadcastLatencySummary(deployments);
  }

  async getConfirmationLatencySummary(
    query: ListDeploymentsQuery = {},
  ): Promise<ConfirmationLatencySummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildConfirmationLatencySummary(deployments);
  }

  async getCompletionSignalSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<CompletionSignalSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildCompletionSignalSummary(deployments);
  }

  async getApprovalExpirySummary(query: ListDeploymentsQuery = {}): Promise<ApprovalExpirySummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildApprovalExpirySummary(deployments);
  }

  async getRollbackDebtSummary(query: ListDeploymentsQuery = {}): Promise<RollbackDebtSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildRollbackDebtSummary(deployments);
  }

  async getRetryExhaustionSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<RetryExhaustionSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });
    const maxAttempts = this.configService.get<number>('runtime.maxAttempts') || 4;

    return buildRetryExhaustionSummary(deployments, maxAttempts);
  }

  async getReleaseCollisionSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<ReleaseCollisionSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildReleaseCollisionSummary(deployments);
  }

  async getSignerDriftSummary(query: ListDeploymentsQuery = {}): Promise<SignerDriftSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildSignerDriftSummary(deployments);
  }

  async getBroadcastBacklogSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<BroadcastBacklogSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildBroadcastBacklogSummary(deployments);
  }

  async getQueueSaturationSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<QueueSaturationSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildQueueSaturationSummary(deployments);
  }

  async getFinalityLagSummary(query: ListDeploymentsQuery = {}): Promise<FinalityLagSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildFinalityLagSummary(deployments);
  }

  async getGasVarianceSummary(query: ListDeploymentsQuery = {}): Promise<GasVarianceSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildGasVarianceSummary(deployments);
  }

  async getNonceGapSummary(query: ListDeploymentsQuery = {}): Promise<NonceGapSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildNonceGapSummary(deployments);
  }

  async getSigningLatencySummary(
    query: ListDeploymentsQuery = {},
  ): Promise<SigningLatencySummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildSigningLatencySummary(deployments);
  }

  async getApprovalHandoffSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<ApprovalHandoffSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildApprovalHandoffSummary(deployments);
  }

  async getManifestDriftSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<ManifestDriftSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildManifestDriftSummary(deployments);
  }

  async getRollbackTimingSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<RollbackTimingSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildRollbackTimingSummary(deployments);
  }

  async getDeploymentThroughputSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<DeploymentThroughputSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildDeploymentThroughputSummary(deployments);
  }

  async getAuditCoverageSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<AuditCoverageSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildAuditCoverageSummary(deployments);
  }

  async getReleaseCadenceSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<ReleaseCadenceSummary> {
    const deployments = await this.listRequests({
      ...query,
      includeFailures: true,
    });

    return buildReleaseCadenceSummary(deployments);
  }

  async getFailureRecoverySummary(
    query: ListDeploymentsQuery = {},
  ): Promise<FailureRecoverySummary> {
    const deployments = await this.loadReportingDeployments(query);
    const maxAttempts = this.configService.get<number>('runtime.maxAttempts') || 4;

    return buildFailureRecoverySummary(deployments, maxAttempts);
  }

  async getValidationDriftSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<ValidationDriftSummary> {
    const deployments = await this.loadReportingDeployments(query);

    return buildValidationDriftSummary(deployments);
  }

  async getApprovalOverrideSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<ApprovalOverrideSummary> {
    const deployments = await this.loadReportingDeployments(query);

    return buildApprovalOverrideSummary(deployments);
  }

  async getCompletionWindowSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<CompletionWindowSummary> {
    const deployments = await this.loadReportingDeployments(query);

    return buildCompletionWindowSummary(deployments);
  }

  async getReleaseReadinessSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<ReleaseReadinessSummary> {
    const deployments = await this.loadReportingDeployments(query);

    return buildReleaseReadinessSummary(deployments);
  }

  async getFailureEscalationSummary(
    query: ListDeploymentsQuery = {},
  ): Promise<FailureEscalationSummary> {
    const deployments = await this.loadReportingDeployments(query);

    return buildFailureEscalationSummary(deployments);
  }

  async getWorkerCapacitySummary(
    query: ListDeploymentsQuery = {},
  ): Promise<WorkerCapacitySummary> {
    const deployments = await this.loadReportingDeployments(query);

    return buildWorkerCapacitySummary(deployments);
  }

  async listApprovalQueue(limit?: number): Promise<ApprovalQueueEntry[]> {
    const deployments = await this.deploymentRepository.find({
      where: {
        status: DeploymentStatus.Pending,
      },
      order: {
        approvalRequestedAt: 'ASC',
        createdAt: 'ASC',
      },
      take: this.normalizeListLimit(limit),
    });

    return deployments
      .filter((deployment) => this.requiresManualApproval(deployment.environment))
      .map((deployment) => toApprovalQueueEntry(deployment))
      .sort((left, right) => this.compareApprovalQueueEntries(left, right))
      .filter((deployment) => deployment.approvalStatus !== 'approved');
  }

  async getHealth(id: string): Promise<DeploymentHealth> {
    const deployment = await this.getRequestById(id);
    const heartbeat = await this.deploymentCoordinator.readBroadcastHeartbeat(deployment.id);
    const snapshot = await this.deploymentCoordinator.snapshot(deployment.id);

    return buildDeploymentHealth(deployment, heartbeat, snapshot);
  }

  async getNonceLease(id: string): Promise<NonceLeaseSummary | null> {
    await this.getRequestById(id);

    return this.nonceAllocator.findLeaseByDeploymentId(id);
  }

  async listNonceLeases(
    walletAddress?: string,
    network?: TargetNetwork,
    limit?: number,
  ): Promise<NonceLeaseSummary[]> {
    return this.nonceAllocator.listRecentLeases(walletAddress, network, limit);
  }

  async getRetryReview(id: string): Promise<DeploymentRetryReview> {
    const deployment = await this.getRequestById(id);
    const maxAttempts = this.configService.get<number>('runtime.maxAttempts') || 4;

    return toDeploymentRetryReview(deployment, maxAttempts);
  }

  async getApprovalSnapshot(id: string): Promise<DeploymentApprovalSnapshot> {
    const deployment = await this.getRequestById(id);

    return toDeploymentApprovalSnapshot(
      deployment,
      this.requiresManualApproval(deployment.environment),
    );
  }

  async markReady(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);

    if (this.requiresManualApproval(deployment.environment) && isApprovalExpired(deployment)) {
      deployment.metadata = buildExpiredApprovalMetadata(deployment.metadata);
      await this.deploymentRepository.save(deployment);
      throw new BadRequestException(`Deployment ${deployment.id} approval window expired`);
    }

    if (this.requiresManualApproval(deployment.environment) && !deployment.approvedAt) {
      throw new BadRequestException(`Deployment ${deployment.id} requires manual approval`);
    }

    const claimed = await this.deploymentCoordinator.claimBroadcastWindow(deployment);

    if (!claimed) {
      return this.markFailed(id, 'deployment already has an active broadcast worker');
    }
    const validating = this.stateMachine.transition(
      deployment,
      DeploymentStatus.Validating,
      'validate-manifest',
    );
    const ready = this.stateMachine.transition(
      validating,
      DeploymentStatus.Ready,
      'await-broadcast',
    );
    const nonceLeaseSeconds = this.configService.get<number>(
      `network.${deployment.network}.reserveNonceLeaseSeconds`,
    ) || 45;

    const lease = await this.nonceAllocator.reserve(
      deployment.id,
      deployment.requestedBy,
      deployment.network,
      nonceLeaseSeconds,
    );
    ready.metadata = {
      ...(ready.metadata || {}),
      nonceLeaseId: lease.id,
      reservedNonce: lease.nonce,
      nonceLeaseExpiresAt: lease.expiresAt.toISOString(),
    };
    const signedTransaction = await this.kmsSigner.signDeployment(
      ready,
      deployment.requestedBy,
    );
    ready.signedTransactionHash = signedTransaction.txHash;
    ready.signerKeyId = signedTransaction.signerKeyId;
    ready.metadata = {
      ...(ready.metadata || {}),
      signerAlgorithm: signedTransaction.algorithm,
      digestFingerprint: signedTransaction.digestFingerprint,
      signingIntent: signedTransaction.signingIntent,
    };

    return this.deploymentRepository.save(ready);
  }

  async approveRequest(
    id: string,
    approvedBy: string,
    overrideReason?: string,
  ): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);

    if (!this.requiresManualApproval(deployment.environment)) {
      deployment.metadata = {
        ...(deployment.metadata || {}),
        approvalStatus: 'not-required',
      };
      return this.deploymentRepository.save(deployment);
    }

    if (deployment.approvedAt) {
      return deployment;
    }

    if (deployment.approvalExpiresAt && deployment.approvalExpiresAt.getTime() < Date.now()) {
      deployment.metadata = buildExpiredApprovalMetadata(deployment.metadata);
      await this.deploymentRepository.save(deployment);
      throw new BadRequestException(`Deployment ${deployment.id} approval window expired`);
    }

    deployment.approvedAt = new Date();
    deployment.approvedBy = approvedBy;
    deployment.approvalOverrideReason = overrideReason || null;
    deployment.metadata = {
      ...(deployment.metadata || {}),
      approvalStatus: 'approved',
      approvalWindowMinutes: this.getApprovalWindowMinutes(deployment.environment),
      approvedWithOverride: Boolean(overrideReason),
    };

    return this.deploymentRepository.save(deployment);
  }

  async markFailed(id: string, failureReason: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);
    const classification = classifyDeploymentFailure(failureReason);
    const failed = this.stateMachine.transition(
      deployment,
      DeploymentStatus.Failed,
      'record-failure',
      failureReason,
    );
    failed.rollbackPlan = this.rollbackPlanBuilder.build(deployment);
    const rollbackSummary = summarizeRollbackPlan(failed.rollbackPlan as any);
    failed.metadata = {
      ...(failed.metadata || {}),
      failureCategory: classification.category,
      retryableFailure: classification.retryable,
      failureOperatorAction: classification.operatorAction,
      rollbackRequiredSteps: rollbackSummary.requiredSteps,
      rollbackOptionalSteps: rollbackSummary.optionalSteps,
      rollbackHasChainFinalityWait: rollbackSummary.hasChainFinalityWait,
    };

    await this.nonceAllocator.releaseByDeploymentId(deployment.id);
    await this.deploymentCoordinator.releaseBroadcastWindow(deployment.id);

    return this.deploymentRepository.save(failed);
  }

  async retryFailedDeployment(id: string): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);
    const maxAttempts = this.configService.get<number>('runtime.maxAttempts') || 4;

    if (!this.stateMachine.canRetry(deployment, maxAttempts)) {
      return deployment;
    }

    if (
      deployment.metadata &&
      typeof deployment.metadata.retryableFailure === 'boolean' &&
      deployment.metadata.retryableFailure === false
    ) {
      return deployment;
    }

    const retried = this.stateMachine.transition(
      deployment,
      DeploymentStatus.Pending,
      'queued',
    );
    const retryBudget = this.gasPolicy.tuneForRetry(
      deployment.network,
      deployment.environment,
      deployment.attemptCount,
      deployment.constructorArgs || {},
      {
        gasLimit: deployment.gasLimit || '0',
        gasPrice: deployment.gasPrice || '0',
      },
    );
    retried.gasLimit = retryBudget.gasLimit;
    retried.gasPrice = retryBudget.gasPrice;
    retried.metadata = {
      ...(retried.metadata || {}),
      gasBudgetSource: retryBudget.source,
      retriedAt: new Date().toISOString(),
      retryAttempt: deployment.attemptCount,
      previousNonceLeaseId:
        deployment.metadata && typeof deployment.metadata.nonceLeaseId === 'string'
          ? deployment.metadata.nonceLeaseId
          : undefined,
    };

    return this.deploymentRepository.save(retried);
  }

  async updateMetadata(
    id: string,
    metadata: Record<string, unknown>,
  ): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);
    deployment.metadata = {
      ...(deployment.metadata || {}),
      ...metadata,
    };

    return this.deploymentRepository.save(deployment);
  }

  async recordBroadcastProgress(
    id: string,
    txHash: string,
  ): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);
    const broadcasting = await this.transitionStatus(
      deployment,
      DeploymentStatus.Ready,
      DeploymentStatus.Broadcasting,
      'submitted-to-network',
    );
    broadcasting.metadata = {
      ...(broadcasting.metadata || {}),
      txHash,
      broadcastedAt: new Date().toISOString(),
      phase: 'broadcasted',
    };

    return this.deploymentRepository.save(broadcasting);
  }

  async beginConfirmation(
    id: string,
    blockNumber: number,
  ): Promise<DeploymentRequestEntity> {
    const deployment = await this.getRequestById(id);
    const confirming = await this.transitionStatus(
      deployment,
      DeploymentStatus.Broadcasting,
      DeploymentStatus.Confirming,
      'await-confirmation',
    );
    confirming.metadata = {
      ...(confirming.metadata || {}),
      confirmationStartedAt: new Date().toISOString(),
      firstObservedBlockNumber: blockNumber,
      phase: 'confirming',
    };

    return this.deploymentRepository.save(confirming);
  }

  async transitionStatus(
    deployment: DeploymentRequestEntity,
    fromStatus: DeploymentStatus,
    toStatus: DeploymentStatus,
    step: string,
  ): Promise<DeploymentRequestEntity> {
    if (deployment.status !== fromStatus) {
      deployment.status = fromStatus;
    }

    const transitioned = this.stateMachine.transition(deployment, toStatus, step);

    return this.deploymentRepository.save(transitioned);
  }

  private requiresManualApproval(environment: DeploymentEnvironment): boolean {
    return this.getEnvironmentPolicy(environment).requireManualApproval;
  }

  private getApprovalWindowMinutes(environment: DeploymentEnvironment): number {
    const configured = this.getEnvironmentPolicy(environment).approvalWindowMinutes;

    if (!configured || configured < 5) {
      return 30;
    }

    return configured;
  }

  private assertNetworkAllowed(
    environment: DeploymentEnvironment,
    network: TargetNetwork,
  ): void {
    if (network !== TargetNetwork.Mainnet) {
      return;
    }

    const policy = this.getEnvironmentPolicy(environment);

    if (!policy.allowMainnet) {
      throw new BadRequestException(
        `Environment ${environment} is not allowed to deploy to ${network}`,
      );
    }
  }

  private getEnvironmentPolicy(environment: DeploymentEnvironment): EnvironmentPolicy {
    const policy = this.configService.get<EnvironmentPolicy>(`environmentPolicy.${environment}`);

    return policy || {
      allowMainnet: false,
      requireManualApproval: false,
      rollbackOnFailure: false,
      auditBroadcasts: false,
      allowConcurrentDeployments: true,
      approvalWindowMinutes: 30,
    };
  }

  private normalizeListLimit(limit?: number): number {
    if (!limit || limit < 1) {
      return 50;
    }

    return Math.min(limit, 100);
  }

  private loadReportingDeployments(
    query: ListDeploymentsQuery = {},
  ): Promise<DeploymentRequestEntity[]> {
    return this.listRequests({
      ...query,
      includeFailures: true,
    });
  }

  private compareApprovalQueueEntries(
    left: ApprovalQueueEntry,
    right: ApprovalQueueEntry,
  ): number {
    const priorityWeights: Record<ApprovalQueueEntry['priority'], number> = {
      critical: 0,
      high: 1,
      normal: 2,
    };
    const priorityDifference = priorityWeights[left.priority] - priorityWeights[right.priority];

    if (priorityDifference !== 0) {
      return priorityDifference;
    }

    if (left.waitingMinutes !== right.waitingMinutes) {
      return right.waitingMinutes - left.waitingMinutes;
    }

    return left.requestedAt.getTime() - right.requestedAt.getTime();
  }
}
