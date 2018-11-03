import { DeploymentRequestEntity } from './deployment-request.entity';

export type DeploymentMetadata = Record<string, unknown> | null | undefined;

function readMetadata(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): DeploymentMetadata {
  if (
    deploymentOrMetadata &&
    typeof deploymentOrMetadata === 'object' &&
    'metadata' in deploymentOrMetadata
  ) {
    return (deploymentOrMetadata as DeploymentRequestEntity).metadata;
  }

  return deploymentOrMetadata as DeploymentMetadata;
}

export function readMetadataString(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
  key: string,
): string | null {
  const metadata = readMetadata(deploymentOrMetadata);

  if (!metadata || typeof metadata[key] !== 'string') {
    return null;
  }

  return metadata[key] as string;
}

export function readMetadataBoolean(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
  key: string,
): boolean | null {
  const metadata = readMetadata(deploymentOrMetadata);

  if (!metadata || typeof metadata[key] !== 'boolean') {
    return null;
  }

  return metadata[key] as boolean;
}

export function readMetadataNumber(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
  key: string,
): number | null {
  const metadata = readMetadata(deploymentOrMetadata);

  if (!metadata || typeof metadata[key] !== 'number') {
    return null;
  }

  return metadata[key] as number;
}

export function readMetadataDate(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
  key: string,
): Date | null {
  const metadata = readMetadata(deploymentOrMetadata);

  if (!metadata) {
    return null;
  }

  if (metadata[key] instanceof Date) {
    return metadata[key] as Date;
  }

  if (typeof metadata[key] !== 'string') {
    return null;
  }

  const parsed = new Date(metadata[key] as string);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed;
}

export function readApprovalStatus(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): string {
  return readMetadataString(deploymentOrMetadata, 'approvalStatus') || 'unknown';
}

export function readFailureCategory(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): string | null {
  return readMetadataString(deploymentOrMetadata, 'failureCategory');
}

export function readFailureOperatorAction(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): string | null {
  return readMetadataString(deploymentOrMetadata, 'failureOperatorAction');
}

export function readGasBudgetSource(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): string | null {
  return readMetadataString(deploymentOrMetadata, 'gasBudgetSource');
}

export function readRequestedGasPrice(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): string | null {
  return readMetadataString(deploymentOrMetadata, 'requestedGasPrice');
}

export function readDigestFingerprint(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): string | null {
  return readMetadataString(deploymentOrMetadata, 'digestFingerprint');
}

export function readRetryableFailure(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): boolean | null {
  return readMetadataBoolean(deploymentOrMetadata, 'retryableFailure');
}

export function readPhase(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): string | null {
  return readMetadataString(deploymentOrMetadata, 'phase');
}

export function readBroadcastedAt(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): Date | null {
  return readMetadataDate(deploymentOrMetadata, 'broadcastedAt');
}

export function readConfirmationStartedAt(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): Date | null {
  return readMetadataDate(deploymentOrMetadata, 'confirmationStartedAt');
}

export function readRetriedAt(
  deploymentOrMetadata: DeploymentRequestEntity | DeploymentMetadata,
): Date | null {
  return readMetadataDate(deploymentOrMetadata, 'retriedAt');
}
