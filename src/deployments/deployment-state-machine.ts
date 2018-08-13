import { BadRequestException } from '@nestjs/common';
import { DeploymentRequestEntity, DeploymentStatus } from './deployment-request.entity';

const allowedTransitions: Record<DeploymentStatus, DeploymentStatus[]> = {
  [DeploymentStatus.Pending]: [DeploymentStatus.Validating, DeploymentStatus.Failed],
  [DeploymentStatus.Validating]: [DeploymentStatus.Ready, DeploymentStatus.Failed],
  [DeploymentStatus.Ready]: [DeploymentStatus.Broadcasting, DeploymentStatus.Failed],
  [DeploymentStatus.Broadcasting]: [DeploymentStatus.Confirming, DeploymentStatus.RollingBack, DeploymentStatus.Failed],
  [DeploymentStatus.Confirming]: [DeploymentStatus.Succeeded, DeploymentStatus.RollingBack, DeploymentStatus.Failed],
  [DeploymentStatus.Succeeded]: [],
  [DeploymentStatus.Failed]: [DeploymentStatus.Pending],
  [DeploymentStatus.RollingBack]: [DeploymentStatus.Failed],
};

export class DeploymentStateMachine {
  transition(
    request: DeploymentRequestEntity,
    nextStatus: DeploymentStatus,
    step: string,
    failureReason?: string,
  ): DeploymentRequestEntity {
    const candidates = allowedTransitions[request.status] || [];

    if (!candidates.includes(nextStatus)) {
      throw new BadRequestException(
        `Cannot transition deployment ${request.id} from ${request.status} to ${nextStatus}`,
      );
    }

    request.status = nextStatus;
    request.currentStep = step;
    request.lastTransitionAt = new Date();

    if (nextStatus === DeploymentStatus.Failed) {
      request.failureReason = failureReason || 'unknown deployment failure';
      request.attemptCount += 1;
      request.currentStep = 'failed';
      return request;
    }

    if (nextStatus === DeploymentStatus.Pending) {
      request.failureReason = null;
      request.currentStep = 'queued';
    }

    return request;
  }

  canRetry(request: DeploymentRequestEntity, maxAttempts: number): boolean {
    return request.status === DeploymentStatus.Failed && request.attemptCount < maxAttempts;
  }
}
