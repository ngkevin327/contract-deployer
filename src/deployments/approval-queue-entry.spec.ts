import { DeploymentEnvironment } from './dto/create-deployment-request.dto';
import { toApprovalQueueEntry } from './approval-queue-entry';
import { DeploymentStatus } from './deployment-request.entity';

describe('ApprovalQueueEntry', () => {
  it('flags production requests that are close to expiry for escalation', () => {
    const entry = toApprovalQueueEntry(
      {
        id: 'dep-approval-1',
        releaseId: 'rel-approval-1',
        contractName: 'TreasuryVault',
        requestedBy: 'release-operator',
        environment: DeploymentEnvironment.Production,
        network: 'mainnet',
        status: DeploymentStatus.Pending,
        currentStep: 'waiting-approval',
        metadata: {
          approvalStatus: 'pending',
          approvedWithOverride: false,
        },
        approvalRequestedAt: new Date('2018-09-18T13:00:00.000Z'),
        approvalExpiresAt: new Date('2018-09-18T13:08:00.000Z'),
        approvalOverrideReason: null,
        approvedBy: null,
      } as any,
      new Date('2018-09-18T13:04:00.000Z'),
    );

    expect(entry).toMatchObject({
      approvalStatus: 'pending',
      priority: 'high',
      approvalAgeBand: 'aging',
      requiresAttention: true,
      overrideReasonRecorded: false,
    });
  });

  it('marks expired approvals with the highest queue priority', () => {
    const entry = toApprovalQueueEntry(
      {
        id: 'dep-approval-2',
        releaseId: 'rel-approval-2',
        contractName: 'Governor',
        requestedBy: 'release-operator',
        environment: DeploymentEnvironment.Staging,
        network: 'rinkeby',
        status: DeploymentStatus.Pending,
        currentStep: 'waiting-approval',
        metadata: {
          approvalStatus: 'pending',
          approvedWithOverride: true,
        },
        approvalRequestedAt: new Date('2018-09-18T12:20:00.000Z'),
        approvalExpiresAt: new Date('2018-09-18T12:45:00.000Z'),
        approvalOverrideReason: 'release director approved late smoke deploy',
        approvedBy: null,
      } as any,
      new Date('2018-09-18T12:50:00.000Z'),
    );

    expect(entry).toMatchObject({
      approvalStatus: 'expired',
      priority: 'critical',
      approvalAgeBand: 'stale',
      requiresAttention: true,
      overrideReasonRecorded: true,
      expiresInMinutes: -5,
    });
  });

  it('keeps fresh staging approvals in the normal queue band', () => {
    const entry = toApprovalQueueEntry(
      {
        id: 'dep-approval-3',
        releaseId: 'rel-approval-3',
        contractName: 'Registry',
        requestedBy: 'platform-release',
        environment: DeploymentEnvironment.Staging,
        network: 'rinkeby',
        status: DeploymentStatus.Pending,
        currentStep: null,
        metadata: {
          approvalStatus: 'pending',
        },
        approvalRequestedAt: new Date('2018-09-18T14:00:00.000Z'),
        approvalExpiresAt: new Date('2018-09-18T14:45:00.000Z'),
        approvalOverrideReason: null,
        approvedBy: null,
      } as any,
      new Date('2018-09-18T14:05:00.000Z'),
    );

    expect(entry).toMatchObject({
      priority: 'normal',
      approvalAgeBand: 'fresh',
      requiresAttention: false,
      waitingMinutes: 5,
      expiresInMinutes: 40,
    });
  });
});
