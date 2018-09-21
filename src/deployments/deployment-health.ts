import { BroadcastLagSummary, summarizeBroadcastLag } from './broadcast-lag';
import { BroadcastSnapshot } from './redis-deployment-coordinator';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface DeploymentHealth extends BroadcastLagSummary {
  deploymentId: string;
  status: string;
  currentStep: string | null;
  network: string;
  environment: string;
  lastHeartbeatAt: number | null;
  snapshotPhase: string | null;
  heartbeatLagMs: number | null;
  hasReservedNonce: boolean;
  hasSignedTransaction: boolean;
}

export function buildDeploymentHealth(
  deployment: DeploymentRequestEntity,
  heartbeat: number | null,
  snapshot: BroadcastSnapshot,
  now = Date.now(),
): DeploymentHealth {
  const lagSummary = summarizeBroadcastLag(heartbeat, snapshot, now);

  return {
    ...lagSummary,
    deploymentId: deployment.id,
    status: deployment.status,
    currentStep: deployment.currentStep,
    network: deployment.network,
    environment: deployment.environment,
    lastHeartbeatAt: heartbeat,
    snapshotPhase: snapshot.phase || null,
    heartbeatLagMs: typeof heartbeat === 'number' ? now - heartbeat : null,
    hasReservedNonce: typeof snapshot.reservedNonce === 'number',
    hasSignedTransaction: Boolean(deployment.signedTransactionHash),
  };
}
