import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { TargetNetwork } from './dto/create-deployment-request.dto';

@Entity({ name: 'nonce_leases' })
export class NonceLeaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column()
  deploymentId!: string;

  @Column({ type: 'varchar' })
  network!: TargetNetwork;

  @Column()
  walletAddress!: string;

  @Column({ type: 'integer' })
  nonce!: number;

  @Column({ type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ default: false })
  released!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
