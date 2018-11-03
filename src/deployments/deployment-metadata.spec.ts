import {
  readApprovalStatus,
  readBroadcastedAt,
  readConfirmationStartedAt,
  readDigestFingerprint,
  readFailureCategory,
  readFailureOperatorAction,
  readGasBudgetSource,
  readMetadataBoolean,
  readMetadataDate,
  readMetadataNumber,
  readMetadataString,
  readPhase,
  readRequestedGasPrice,
  readRetriedAt,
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
    expect(
      readMetadataDate(
        {
          broadcastedAt: '2018-11-05T10:20:00.000Z',
        },
        'broadcastedAt',
      ),
    ).toEqual(new Date('2018-11-05T10:20:00.000Z'));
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
    expect(readBroadcastedAt({ metadata: {} } as any)).toBeNull();
    expect(readConfirmationStartedAt({ metadata: {} } as any)).toBeNull();
    expect(readRetriedAt({ metadata: {} } as any)).toBeNull();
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
    expect(
      readMetadataDate(
        {
          broadcastedAt: 1536330000000,
        },
        'broadcastedAt',
      ),
    ).toBeNull();
    expect(
      readMetadataDate(
        {
          broadcastedAt: 'not-a-date',
        },
        'broadcastedAt',
      ),
    ).toBeNull();
  });

  it('reads timestamp helpers from a deployment entity shape', () => {
    expect(
      readBroadcastedAt({
        metadata: {
          broadcastedAt: '2018-11-05T10:20:00.000Z',
        },
      } as any),
    ).toEqual(new Date('2018-11-05T10:20:00.000Z'));
    expect(
      readConfirmationStartedAt({
        metadata: {
          confirmationStartedAt: '2018-11-05T10:25:00.000Z',
        },
      } as any),
    ).toEqual(new Date('2018-11-05T10:25:00.000Z'));
    expect(
      readRetriedAt({
        metadata: {
          retriedAt: '2018-11-05T10:30:00.000Z',
        },
      } as any),
    ).toEqual(new Date('2018-11-05T10:30:00.000Z'));
  });

  it('accepts Date instances without reparsing', () => {
    const broadcastedAt = new Date('2018-11-05T11:00:00.000Z');

    expect(
      readMetadataDate(
        {
          broadcastedAt,
        },
        'broadcastedAt',
      ),
    ).toBe(broadcastedAt);
  });

  it('returns null when metadata is absent while reading dates', () => {
    expect(readMetadataDate(undefined, 'broadcastedAt')).toBeNull();
    expect(readMetadataDate(null, 'broadcastedAt')).toBeNull();
  });
});
