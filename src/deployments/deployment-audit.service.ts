import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeploymentAuditEntity } from './deployment-audit.entity';
import { DeploymentRequestEntity } from './deployment-request.entity';
import { DeploymentTimelineEvent, toDeploymentTimelineEvent } from './deployment-timeline';

const redactedKeys = [
  'signerKeyId',
  'signedTransactionHash',
  'rawTransaction',
  'kmsKeyArn',
  'privateKey',
  'approvalOverrideReason',
  'kmsRequest',
  'signature',
];

@Injectable()
export class DeploymentAuditService {
  constructor(
    @InjectRepository(DeploymentAuditEntity)
    private readonly auditRepository: Repository<DeploymentAuditEntity>,
  ) {}

  async record(
    deployment: DeploymentRequestEntity,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<DeploymentAuditEntity> {
    const event = this.auditRepository.create({
      deploymentId: deployment.id,
      eventType,
      payload: this.buildPayload(deployment, payload),
    });

    return this.auditRepository.save(event);
  }

  async listRecent(
    deploymentId: string,
    limit = 25,
  ): Promise<DeploymentAuditEntity[]> {
    return this.auditRepository.find({
      where: { deploymentId },
      order: { createdAt: 'DESC' },
      take: this.normalizeLimit(limit),
    });
  }

  async listTimeline(
    deploymentId: string,
    limit = 40,
  ): Promise<DeploymentTimelineEvent[]> {
    const audits = await this.auditRepository.find({
      where: { deploymentId },
      order: { createdAt: 'ASC' },
      take: this.normalizeLimit(limit),
    });

    return audits.map((audit) => toDeploymentTimelineEvent(audit));
  }

  private buildPayload(
    deployment: DeploymentRequestEntity,
    payload: Record<string, unknown>,
  ): Record<string, unknown> {
    return {
      releaseId: deployment.releaseId,
      contractName: deployment.contractName,
      requestedBy: deployment.requestedBy,
      status: deployment.status,
      environment: deployment.environment,
      network: deployment.network,
      currentStep: deployment.currentStep,
      attemptCount: deployment.attemptCount,
      signerKeyId: deployment.signerKeyId,
      approvalOverrideReason: deployment.approvalOverrideReason,
      metadata: this.sanitizeValue(deployment.metadata || {}),
      ...this.sanitizeValue(payload),
    };
  }

  private sanitizeValue(value: unknown): unknown {
    if (Array.isArray(value)) {
      return value.map((entry) => this.sanitizeValue(entry));
    }

    if (!value || typeof value !== 'object') {
      return value;
    }

    return Object.keys(value as Record<string, unknown>).reduce<Record<string, unknown>>(
      (sanitized, key) => {
        const entry = (value as Record<string, unknown>)[key];

        if (redactedKeys.includes(key)) {
          sanitized[key] = '[redacted]';
          return sanitized;
        }

        if (key === 'constructorArgs' && entry && typeof entry === 'object') {
          sanitized[key] = this.summarizeConstructorArgs(entry as Record<string, unknown>);
          return sanitized;
        }

        if (key === 'rollbackPlan' && Array.isArray(entry)) {
          sanitized[key] = (entry as unknown[]).map((step) => this.summarizeRollbackStep(step));
          return sanitized;
        }

        if (key === 'failureReason' && typeof entry === 'string') {
          sanitized[key] = entry.slice(0, 160);
          return sanitized;
        }

        sanitized[key] = this.sanitizeValue(entry);
        return sanitized;
      },
      {},
    );
  }

  private summarizeConstructorArgs(args: Record<string, unknown>): Record<string, unknown> {
    return {
      keyCount: Object.keys(args).length,
      keys: Object.keys(args).sort(),
    };
  }

  private summarizeRollbackStep(step: unknown): unknown {
    if (!step || typeof step !== 'object') {
      return step;
    }

    const record = step as Record<string, unknown>;

    return {
      name: record.name,
      status: record.status,
      hasContext: Boolean(record.context),
    };
  }

  private normalizeLimit(limit: number): number {
    if (!limit || limit < 1) {
      return 25;
    }

    return Math.min(limit, 100);
  }
}
