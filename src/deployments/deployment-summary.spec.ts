import { toDeploymentSummary } from './deployment-summary';

describe('toDeploymentSummary', () => {
  it('exposes failure category and operator action from deployment metadata', () => {
    expect(
      toDeploymentSummary({
        id: 'dep-301',
        releaseId: 'rel-301',
        contractName: 'TreasuryVault',
        environment: 'staging',
        network: 'rinkeby',
        status: 'failed',
        currentStep: 'failed',
        attemptCount: 2,
        requestedBy: 'release-operator',
        approvedBy: 'release-manager',
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'rpc',
          failureOperatorAction: 'inspect-rpc',
          digestFingerprint: 'abc123def456',
        },
        createdAt: new Date('2018-10-02T09:00:00-05:00'),
        updatedAt: new Date('2018-10-02T09:10:00-05:00'),
      } as any),
    ).toEqual(
      expect.objectContaining({
        failureCategory: 'rpc',
        failureOperatorAction: 'inspect-rpc',
        digestFingerprint: 'abc123def456',
      }),
    );
  });

  it('defaults optional summary metadata to null when absent', () => {
    expect(
      toDeploymentSummary({
        id: 'dep-302',
        releaseId: 'rel-302',
        contractName: 'Factory',
        environment: 'development',
        network: 'kovan',
        status: 'pending',
        currentStep: null,
        attemptCount: 0,
        requestedBy: 'platform-release',
        approvedBy: null,
        metadata: {},
        createdAt: new Date('2018-10-02T09:15:00-05:00'),
        updatedAt: new Date('2018-10-02T09:16:00-05:00'),
      } as any),
    ).toEqual(
      expect.objectContaining({
        failureCategory: null,
        failureOperatorAction: null,
        digestFingerprint: null,
      }),
    );
  });

  it('preserves approval status alongside failure guidance', () => {
    expect(
      toDeploymentSummary({
        id: 'dep-303',
        releaseId: 'rel-303',
        contractName: 'Governor',
        environment: 'production',
        network: 'mainnet',
        status: 'failed',
        currentStep: 'failed',
        attemptCount: 1,
        requestedBy: 'release-operator',
        approvedBy: 'release-manager',
        metadata: {
          approvalStatus: 'approved',
          failureCategory: 'approval',
          failureOperatorAction: 'review-approval',
        },
        createdAt: new Date('2018-10-02T10:00:00-05:00'),
        updatedAt: new Date('2018-10-02T10:01:00-05:00'),
      } as any),
    ).toEqual(
      expect.objectContaining({
        approvalStatus: 'approved',
        failureCategory: 'approval',
        failureOperatorAction: 'review-approval',
      }),
    );
  });

  it('surfaces dampened retry gas budgets in summaries', () => {
    expect(
      toDeploymentSummary({
        id: 'dep-304',
        releaseId: 'rel-304',
        contractName: 'Governor',
        environment: 'production',
        network: 'mainnet',
        status: 'pending',
        currentStep: 'queued',
        attemptCount: 3,
        requestedBy: 'release-operator',
        approvedBy: 'release-manager',
        metadata: {
          approvalStatus: 'approved',
          gasBudgetSource: 'retry-dampened',
        },
        createdAt: new Date('2018-10-03T10:00:00-05:00'),
        updatedAt: new Date('2018-10-03T10:01:00-05:00'),
      } as any),
    ).toEqual(
      expect.objectContaining({
        gasBudgetSource: 'retry-dampened',
      }),
    );
  });
});
