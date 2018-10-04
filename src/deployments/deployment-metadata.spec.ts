import {
  readApprovalStatus,
  readDigestFingerprint,
  readFailureCategory,
  readFailureOperatorAction,
  readGasBudgetSource,
  readMetadataBoolean,
  readMetadataNumber,
  readMetadataString,
  readPhase,
  readRequestedGasPrice,
  readRetryableFailure,
} from './deployment-metadata';

describe('deployment metadata readers', () => {
  it('reads string fields from a metadata object', () => {
    expect(
      readMetadataString(
        {
          approvalStatus: 'approved',
          gasBudgetSource: 'manual-override',
        },
        'gasBudgetSource',
      ),
    ).toBe('manual-override');
  });

  it('reads boolean and number fields from metadata', () => {
    expect(
      readMetadataBoolean(
        {
          retryableFailure: true,
        },
        'retryableFailure',
      ),
    ).toBe(true);
    expect(
      readMetadataNumber(
        {
          renewalCount: 3,
        },
        'renewalCount',
      ),
    ).toBe(3);
  });

  it('reads metadata fields from a deployment entity shape', () => {
    expect(
      readGasBudgetSource({
        metadata: {
          gasBudgetSource: 'retry-dampened',
        },
      } as any),
    ).toBe('retry-dampened');
    expect(
      readRequestedGasPrice({
        metadata: {
          requestedGasPrice: '18',
        },
      } as any),
    ).toBe('18');
  });

  it('defaults approval status to unknown when the field is missing', () => {
    expect(readApprovalStatus({ metadata: {} } as any)).toBe('unknown');
    expect(readApprovalStatus(null)).toBe('unknown');
  });

  it('returns null for missing optional metadata fields', () => {
    expect(readFailureCategory({ metadata: null } as any)).toBeNull();
    expect(readFailureOperatorAction({ metadata: {} } as any)).toBeNull();
    expect(readDigestFingerprint(undefined)).toBeNull();
    expect(readRetryableFailure(undefined)).toBeNull();
    expect(readPhase({ metadata: {} } as any)).toBeNull();
  });

  it('ignores mismatched metadata field types', () => {
    expect(
      readMetadataString(
        {
          gasBudgetSource: 12,
        },
        'gasBudgetSource',
      ),
    ).toBeNull();
    expect(
      readMetadataBoolean(
        {
          retryableFailure: 'true',
        },
        'retryableFailure',
      ),
    ).toBeNull();
    expect(
      readMetadataNumber(
        {
          renewalCount: '3',
        },
        'renewalCount',
      ),
    ).toBeNull();
  });
});
