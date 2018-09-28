import { DeploymentAuditEntity } from './deployment-audit.entity';

export interface DeploymentTimelineEvent {
  id: string;
  eventType: string;
  createdAt: Date;
  summary: string;
  severity: 'normal' | 'high';
  actor: string | null;
}

export function toDeploymentTimelineEvent(
  audit: DeploymentAuditEntity,
): DeploymentTimelineEvent {
  const payload = audit.payload || {};
  const phase = typeof payload.phase === 'string' ? payload.phase : null;
  const step = typeof payload.currentStep === 'string' ? payload.currentStep : null;
  const actor = typeof payload.requestedBy === 'string'
    ? payload.requestedBy
    : typeof payload.approvedBy === 'string'
      ? payload.approvedBy
      : null;
  const summaryParts = [
    phase,
    step,
  ].filter((value): value is string => Boolean(value));
  const severity =
    audit.eventType === 'deployment.failed' ||
    typeof payload.failureCategory === 'string'
      ? 'high'
      : 'normal';

  return {
    id: audit.id,
    eventType: audit.eventType,
    createdAt: audit.createdAt,
    summary: summaryParts.length ? summaryParts.join(' / ') : audit.eventType,
    severity,
    actor,
  };
}
