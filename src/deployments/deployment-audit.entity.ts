import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'deployment_audit_events' })
export class DeploymentAuditEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  deploymentId!: string;

  @Column()
  eventType!: string;

  @Column({ type: 'jsonb' })
  payload!: Record<string, unknown>;

  @CreateDateColumn()
  createdAt!: Date;
}
