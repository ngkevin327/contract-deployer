import { Body, Controller, Get, Param, Post, Query, ServiceUnavailableException } from '@nestjs/common';
import { CreateDeploymentRequestDto } from './dto/create-deployment-request.dto';
import { ListDeploymentsQuery } from './dto/list-deployments-query.dto';
import { DeploymentAuditService } from './deployment-audit.service';
import { DeploymentOrchestrator } from './deployment-orchestrator';
import { normalizeListDeploymentsQuery } from './deployment-query-normalizer';
import { DeploymentService } from './deployment.service';
import { StaleDeploymentRecovery } from './stale-deployment-recovery';
import { DeploymentWorker } from './deployment-worker';
import { buildWorkerDrainSummary } from './worker-drain-summary';

@Controller('deployments')
export class DeploymentController {
  constructor(
    private readonly deploymentService: DeploymentService,
    private readonly deploymentAuditService: DeploymentAuditService,
    private readonly deploymentOrchestrator: DeploymentOrchestrator,
    private readonly staleDeploymentRecovery: StaleDeploymentRecovery,
    private readonly deploymentWorker?: DeploymentWorker,
  ) {}

  @Post()
  create(@Body() request: CreateDeploymentRequestDto) {
    return this.deploymentService.createRequest(request);
  }

  @Get(':id')
  getById(@Param('id') id: string) {
    return this.deploymentService.getRequestById(id);
  }

  @Get(':id/health')
  health(@Param('id') id: string) {
    return this.deploymentService.getHealth(id);
  }

  @Get(':id/nonce-lease')
  nonceLease(@Param('id') id: string) {
    return this.deploymentService.getNonceLease(id);
  }

  @Get(':id/retry-review')
  retryReview(@Param('id') id: string) {
    return this.deploymentService.getRetryReview(id);
  }

  @Get(':id/approval')
  approval(@Param('id') id: string) {
    return this.deploymentService.getApprovalSnapshot(id);
  }

  @Get()
  list(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.listRequests(normalizeListDeploymentsQuery(query));
  }

  @Get('summaries')
  listSummaries(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.listSummaries(normalizeListDeploymentsQuery(query));
  }

  @Get('summary-rollup')
  summaryRollup(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getStatusRollup(normalizeListDeploymentsQuery(query));
  }

  @Get('failure-rollup')
  failureRollup(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getFailureRollup(normalizeListDeploymentsQuery(query));
  }

  @Get('nonce-leases')
  listNonceLeases(
    @Query('walletAddress') walletAddress?: string,
    @Query('network') network?: string,
    @Query('limit') limit?: string,
  ) {
    return this.deploymentService.listNonceLeases(
      walletAddress,
      network as any,
      limit ? Number(limit) : undefined,
    );
  }

  @Get('recovery-candidates')
  recoveryCandidates(@Query('limit') limit?: string) {
    return this.staleDeploymentRecovery.listCandidates(limit ? Number(limit) : undefined);
  }

  @Get('recovery-candidate-summary')
  recoveryCandidateSummary(@Query('limit') limit?: string) {
    return this.staleDeploymentRecovery.summarizeCandidates(limit ? Number(limit) : undefined);
  }

  @Get('approval-queue')
  approvalQueue(@Query('limit') limit?: string) {
    return this.deploymentService.listApprovalQueue(limit ? Number(limit) : undefined);
  }

  @Get('approval-overview')
  approvalOverview(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getApprovalOverview(normalizeListDeploymentsQuery(query));
  }

  @Get('approval-wait')
  approvalWait(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getApprovalWaitSummary(normalizeListDeploymentsQuery(query));
  }

  @Get('nonce-pressure')
  noncePressure(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getNoncePressure(normalizeListDeploymentsQuery(query));
  }

  @Get('signer-summary')
  signerSummary(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getSignerSummary(normalizeListDeploymentsQuery(query));
  }

  @Get('digest-coverage')
  digestCoverage(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getDigestCoverage(normalizeListDeploymentsQuery(query));
  }

  @Get('release-activity')
  releaseActivity(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getReleaseActivitySummary(normalizeListDeploymentsQuery(query));
  }

  @Get('environment-activity')
  environmentActivity(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getEnvironmentActivitySummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('network-activity')
  networkActivity(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getNetworkActivitySummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('requester-activity')
  requesterActivity(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getRequesterActivitySummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('retry-pressure')
  retryPressure(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getRetryPressureSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('rollback-readiness')
  rollbackReadiness(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getRollbackReadinessSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('broadcast-latency')
  broadcastLatency(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getBroadcastLatencySummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('confirmation-latency')
  confirmationLatency(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getConfirmationLatencySummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('completion-signals')
  completionSignals(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getCompletionSignalSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('approval-expiry')
  approvalExpiry(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getApprovalExpirySummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('rollback-debt')
  rollbackDebt(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getRollbackDebtSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('retry-exhaustion')
  retryExhaustion(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getRetryExhaustionSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('release-collisions')
  releaseCollisions(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getReleaseCollisionSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('signer-drift')
  signerDrift(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getSignerDriftSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('broadcast-backlog')
  broadcastBacklog(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getBroadcastBacklogSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('worker-drain')
  async workerDrain() {
    if (!this.deploymentWorker) {
      throw new ServiceUnavailableException('worker drain inspection unavailable');
    }

    return buildWorkerDrainSummary(await this.deploymentWorker.inspectDrainQueue());
  }

  @Get('queue-saturation')
  queueSaturation(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getQueueSaturationSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('finality-lag')
  finalityLag(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getFinalityLagSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('gas-variance')
  gasVariance(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getGasVarianceSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('nonce-gaps')
  nonceGaps(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getNonceGapSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('signing-latency')
  signingLatency(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getSigningLatencySummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('approval-handoffs')
  approvalHandoffs(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getApprovalHandoffSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('manifest-drift')
  manifestDrift(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getManifestDriftSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('rollback-timing')
  rollbackTiming(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getRollbackTimingSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('throughput')
  throughput(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getDeploymentThroughputSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('audit-coverage')
  auditCoverage(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getAuditCoverageSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('release-cadence')
  releaseCadence(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getReleaseCadenceSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('failure-recovery')
  failureRecovery(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getFailureRecoverySummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('validation-drift')
  validationDrift(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getValidationDriftSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('approval-overrides')
  approvalOverrides(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getApprovalOverrideSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('completion-window')
  completionWindow(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getCompletionWindowSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('release-readiness')
  releaseReadiness(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getReleaseReadinessSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('failure-escalation')
  failureEscalation(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getFailureEscalationSummary(
      normalizeListDeploymentsQuery(query),
    );
  }

  @Get('worker-capacity')
  workerCapacity(@Query() query: ListDeploymentsQuery) {
    return this.deploymentService.getWorkerCapacitySummary(
      normalizeListDeploymentsQuery(query),
    );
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

  @Get(':id/audit')
  audit(@Param('id') id: string, @Query('limit') limit?: string) {
    return this.deploymentAuditService.listRecent(
      id,
      limit ? Number(limit) : undefined,
    );
  }

  @Get(':id/timeline')
  timeline(@Param('id') id: string, @Query('limit') limit?: string) {
    return this.deploymentAuditService.listTimeline(
      id,
      limit ? Number(limit) : undefined,
    );
  }
}
