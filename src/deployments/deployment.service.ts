import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateDeploymentRequestDto } from './dto/create-deployment-request.dto';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

@Injectable()
export class DeploymentService {
  constructor(
    @InjectRepository(DeploymentRequestEntity)
    private readonly deploymentRepository: Repository<DeploymentRequestEntity>,
  ) {}

  async createRequest(request: CreateDeploymentRequestDto): Promise<DeploymentRequestEntity> {
    const entity = this.deploymentRepository.create({
      ...request,
      status: DeploymentStatus.Pending,
      metadata: request.metadata || null,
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

  async listRequests(): Promise<DeploymentRequestEntity[]> {
    return this.deploymentRepository.find({
      order: {
        createdAt: 'DESC',
      },
      take: 50,
    });
  }
}
