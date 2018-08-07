export class DeploymentTransitionError extends Error {
  constructor(
    readonly deploymentId: string,
    readonly from: string,
    readonly to: string,
  ) {
    super(`Unable to transition deployment ${deploymentId} from ${from} to ${to}`);
  }
}
