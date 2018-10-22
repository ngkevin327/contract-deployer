import { filterDeployments, matchesDeploymentFilter } from './deployment-list-filter';

describe('deployment list filters', () => {
  it('filters failed rows out by default', () => {
    expect(
      filterDeployments(
        [
          {
            id: 'dep-1',
            status: 'ready',
            metadata: {},
          },
          {
            id: 'dep-2',
            status: 'failed',
            metadata: {},
          },
        ] as any,
        {},
      ),
    ).toEqual([
      expect.objectContaining({
        id: 'dep-1',
      }),
    ]);
  });

  it('matches approval, override, category, action, and signer filters together', () => {
    expect(
      matchesDeploymentFilter(
        {
          id: 'dep-10',
          status: 'failed',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            approvalStatus: 'approved',
            approvedWithOverride: true,
            failureCategory: 'rpc',
            failureOperatorAction: 'inspect-rpc',
          },
        } as any,
        {
          includeFailures: true,
          approvalStatus: 'approved',
          approvedWithOverride: true,
          failureCategory: 'rpc',
          failureOperatorAction: 'inspect-rpc',
          signerKeyId: 'alias/deployments-production-mainnet',
        },
      ),
    ).toBe(true);
  });

  it('rejects rows when any active metadata filter does not match', () => {
    expect(
      matchesDeploymentFilter(
        {
          id: 'dep-11',
          status: 'failed',
          signerKeyId: 'alias/deployments-production-mainnet',
          metadata: {
            approvalStatus: 'approved',
            approvedWithOverride: false,
            failureCategory: 'approval',
            failureOperatorAction: 'review-approval',
          },
        } as any,
        {
          includeFailures: true,
          approvalStatus: 'approved',
          approvedWithOverride: true,
          failureCategory: 'approval',
          failureOperatorAction: 'review-approval',
          signerKeyId: 'alias/deployments-production-mainnet',
        },
      ),
    ).toBe(false);
  });

  it('keeps signerless rows out of signer-specific filters', () => {
    expect(
      matchesDeploymentFilter(
        {
          id: 'dep-12',
          status: 'ready',
          signerKeyId: null,
          metadata: {
            approvalStatus: 'approved',
          },
        } as any,
        {
          signerKeyId: 'alias/deployments-production-mainnet',
          includeFailures: true,
        },
      ),
    ).toBe(false);
  });

  it('allows non-failed rows through when failures are excluded', () => {
    expect(
      matchesDeploymentFilter(
        {
          id: 'dep-13',
          status: 'ready',
          metadata: {
            approvalStatus: 'pending',
          },
        } as any,
        {
          includeFailures: false,
          approvalStatus: 'pending',
        },
      ),
    ).toBe(true);
  });

  it('leaves rows with missing optional metadata out of metadata-specific filters', () => {
    expect(
      matchesDeploymentFilter(
        {
          id: 'dep-14',
          status: 'failed',
          metadata: {},
        } as any,
        {
          includeFailures: true,
          failureOperatorAction: 'inspect-rpc',
        },
      ),
    ).toBe(false);
  });
});
