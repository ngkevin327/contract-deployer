import { DeploymentAuditEntity } from './deployment-audit.entity';

export interface DeploymentTimelineEvent {
  id: string;
  eventType: string;
  createdAt: Date;
  summary: string;
}

export function toDeploymentTimelineEvent(
  audit: DeploymentAuditEntity,
): DeploymentTimelineEvent {
  const payload = audit.payload || {};
  const phase = typeof payload.phase === 'string' ? payload.phase : null;
  const step = typeof payload.currentStep === 'string' ? payload.currentStep : null;
  const summaryParts = [
    phase,
    step,
  ].filter((value): value is string => Boolean(value));

  return {
    id: audit.id,
    eventType: audit.eventType,
    createdAt: audit.createdAt,
    summary: summaryParts.length ? summaryParts.join(' / ') : audit.eventType,
  };
}
