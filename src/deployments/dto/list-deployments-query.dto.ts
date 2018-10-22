import { DeploymentEnvironment, TargetNetwork } from './create-deployment-request.dto';
import { DeploymentStatus } from '../deployment-request.entity';

export interface ListDeploymentsQuery {
  status?: DeploymentStatus;
  environment?: DeploymentEnvironment;
  network?: TargetNetwork;
  approvalStatus?: string;
  approvedWithOverride?: boolean;
  failureCategory?: string;
  failureOperatorAction?: string;
  signerKeyId?: string;
  requestedBy?: string;
  releaseId?: string;
  contractName?: string;
  includeFailures?: boolean;
  limit?: number;
}
