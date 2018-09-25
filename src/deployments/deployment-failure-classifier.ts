export type DeploymentFailureClass =
  | 'approval'
  | 'coordination'
  | 'rpc'
  | 'signing'
  | 'validation'
  | 'unknown';

export interface DeploymentFailureClassification {
  category: DeploymentFailureClass;
  retryable: boolean;
  operatorAction: 'review-approval' | 'retry' | 'inspect-rpc' | 'inspect-kms' | 'fix-request';
}

export function classifyDeploymentFailure(
  failureReason: string,
): DeploymentFailureClassification {
  const normalized = failureReason.toLowerCase();

  if (normalized.includes('approval')) {
    return {
      category: 'approval',
      retryable: false,
      operatorAction: 'review-approval',
    };
  }

  if (normalized.includes('redis') || normalized.includes('broadcast worker')) {
    return {
      category: 'coordination',
      retryable: true,
      operatorAction: 'retry',
    };
  }

  if (normalized.includes('rpc') || normalized.includes('timeout')) {
    return {
      category: 'rpc',
      retryable: true,
      operatorAction: 'inspect-rpc',
    };
  }

  if (normalized.includes('kms') || normalized.includes('signer')) {
    return {
      category: 'signing',
      retryable: false,
      operatorAction: 'inspect-kms',
    };
  }

  if (normalized.includes('manifest') || normalized.includes('constructor')) {
    return {
      category: 'validation',
      retryable: false,
      operatorAction: 'fix-request',
    };
  }

  return {
    category: 'unknown',
    retryable: false,
    operatorAction: 'retry',
  };
}
