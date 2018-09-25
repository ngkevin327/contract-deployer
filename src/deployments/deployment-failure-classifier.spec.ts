import { classifyDeploymentFailure } from './deployment-failure-classifier';

describe('classifyDeploymentFailure', () => {
  it('marks approval issues as non-retryable', () => {
    expect(classifyDeploymentFailure('approval window expired')).toEqual({
      category: 'approval',
      retryable: false,
      operatorAction: 'review-approval',
    });
  });

  it('marks redis and worker contention as retryable coordination failures', () => {
    expect(classifyDeploymentFailure('deployment already has an active broadcast worker')).toEqual({
      category: 'coordination',
      retryable: true,
      operatorAction: 'retry',
    });
  });

  it('marks rpc turbulence as retryable but operator-visible', () => {
    expect(classifyDeploymentFailure('rpc timeout while waiting for confirmation')).toEqual({
      category: 'rpc',
      retryable: true,
      operatorAction: 'inspect-rpc',
    });
  });

  it('marks signer failures for kms review', () => {
    expect(classifyDeploymentFailure('kms signer rejected digest')).toEqual({
      category: 'signing',
      retryable: false,
      operatorAction: 'inspect-kms',
    });
  });

  it('marks malformed requests as validation failures', () => {
    expect(classifyDeploymentFailure('constructor arg shape invalid')).toEqual({
      category: 'validation',
      retryable: false,
      operatorAction: 'fix-request',
    });
  });
});
