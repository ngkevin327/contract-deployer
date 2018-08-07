import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';

export enum DeploymentStatus {
  Pending = 'pending',
  Validating = 'validating',
  Ready = 'ready',
  Broadcasting = 'broadcasting',
  Confirming = 'confirming',
  Succeeded = 'succeeded',
  Failed = 'failed',
  RollingBack = 'rolling_back',
}

@Entity({ name: 'deployment_requests' })
export class DeploymentRequestEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  releaseId!: string;

  @Column()
  contractName!: string;

  @Column()
  requestedBy!: string;

  @Column({ type: 'varchar' })
  environment!: DeploymentEnvironment;

  @Column({ type: 'varchar' })
  network!: TargetNetwork;

  @Column({ type: 'varchar', default: DeploymentStatus.Pending })
  status!: DeploymentStatus;

  @Column({ type: 'jsonb' })
  constructorArgs!: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, unknown> | null;

  @Column({ type: 'text', nullable: true })
  failureReason!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
