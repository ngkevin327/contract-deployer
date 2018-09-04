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

  @Column({ type: 'numeric', precision: 20, scale: 0, nullable: true })
  gasLimit!: string | null;

  @Column({ type: 'numeric', precision: 20, scale: 0, nullable: true })
  gasPrice!: string | null;

  @Column({ type: 'varchar', nullable: true })
  signerKeyId!: string | null;

  @Column({ type: 'varchar', nullable: true })
  signedTransactionHash!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  approvalRequestedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  approvedAt!: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  approvalExpiresAt!: Date | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  approvedBy!: string | null;

  @Column({ type: 'varchar', length: 240, nullable: true })
  approvalOverrideReason!: string | null;

  @Column({ type: 'jsonb', nullable: true })
  rollbackPlan!: Record<string, unknown> | null;

  @Column({ type: 'integer', default: 0 })
  attemptCount!: number;

  @Column({ type: 'varchar', nullable: true })
  currentStep!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastTransitionAt!: Date | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
