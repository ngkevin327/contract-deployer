import { toDeploymentTimelineEvent } from './deployment-timeline';

describe('toDeploymentTimelineEvent', () => {
  it('includes severity and actor hints in timeline events', () => {
    expect(
      toDeploymentTimelineEvent({
        id: 'audit-1',
        eventType: 'deployment.failed',
        createdAt: new Date('2018-09-28T09:00:00-05:00'),
        payload: {
          phase: 'broadcasted',
          currentStep: 'failed',
          requestedBy: 'release-operator',
          failureCategory: 'rpc',
        },
      } as any),
    ).toEqual({
      id: 'audit-1',
      eventType: 'deployment.failed',
      createdAt: new Date('2018-09-28T14:00:00.000Z'),
      summary: 'broadcasted / failed',
      severity: 'high',
      actor: 'release-operator',
    });
  });

  it('defaults to normal severity when payload does not imply risk', () => {
    expect(
      toDeploymentTimelineEvent({
        id: 'audit-2',
        eventType: 'deployment.ready',
        createdAt: new Date('2018-09-28T09:05:00-05:00'),
        payload: {
          phase: 'ready',
        },
      } as any),
    ).toEqual({
      id: 'audit-2',
      eventType: 'deployment.ready',
      createdAt: new Date('2018-09-28T14:05:00.000Z'),
      summary: 'ready',
      severity: 'normal',
      actor: null,
    });
  });

  it('falls back to approver identity when no requester is present', () => {
    expect(
      toDeploymentTimelineEvent({
        id: 'audit-3',
        eventType: 'deployment.approved',
        createdAt: new Date('2018-09-28T09:10:00-05:00'),
        payload: {
          approvedBy: 'release-manager',
        },
      } as any),
    ).toEqual({
      id: 'audit-3',
      eventType: 'deployment.approved',
      createdAt: new Date('2018-09-28T14:10:00.000Z'),
      summary: 'deployment.approved',
      severity: 'normal',
      actor: 'release-manager',
    });
  });
});
