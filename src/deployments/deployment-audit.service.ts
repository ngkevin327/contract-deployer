import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeploymentAuditEntity } from './deployment-audit.entity';
import { DeploymentRequestEntity } from './deployment-request.entity';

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
      payload: {
        releaseId: deployment.releaseId,
        status: deployment.status,
        ...payload,
      },
    });

    return this.auditRepository.save(event);
  }

  async listRecent(deploymentId: string): Promise<DeploymentAuditEntity[]> {
    return this.auditRepository.find({
      where: { deploymentId },
      order: { createdAt: 'DESC' },
      take: 25,
    });
  }
}
