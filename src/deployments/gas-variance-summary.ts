import {
  readGasBudgetSource,
  readRequestedGasPrice,
} from './deployment-metadata';
import { DeploymentRequestEntity } from './deployment-request.entity';

export interface GasVarianceSummary {
  deploymentsWithGas: number;
  deploymentsWithOverrides: number;
  estimatedGasDeployments: number;
  elevatedGasDeployments: number;
  averageGasPriceGwei: number;
  attentionNetworks: number;
  byNetwork: Array<{
    network: string;
    deploymentCount: number;
    overrideCount: number;
    elevatedGasDeployments: number;
    averageGasPriceGwei: number;
    attentionLevel: string;
  }>;
  bySource: Array<{
    source: string;
    deploymentCount: number;
    networks: string[];
  }>;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    networks: string[];
  }>;
}

export function buildGasVarianceSummary(
  deployments: DeploymentRequestEntity[],
): GasVarianceSummary {
  const deploymentsWithGas = deployments.filter((deployment) => parseGwei(deployment.gasPrice) !== null);
  const networkState = deploymentsWithGas.reduce<
    Record<
      string,
      {
        deploymentCount: number;
        overrideCount: number;
        elevatedGasDeployments: number;
        gasPrices: number[];
      }
    >
  >((memo, deployment) => {
    const current = memo[deployment.network] || {
      deploymentCount: 0,
      overrideCount: 0,
      elevatedGasDeployments: 0,
      gasPrices: [],
    };
    const gasPrice = parseGwei(deployment.gasPrice);

    current.deploymentCount += 1;

    if (gasPrice !== null) {
      current.gasPrices.push(gasPrice);
    }

    if (hasRequestedOverride(deployment)) {
      current.overrideCount += 1;
    }

    if (isElevatedGas(deployment)) {
      current.elevatedGasDeployments += 1;
    }

    memo[deployment.network] = current;
    return memo;
  }, {});
  const sourceState = deploymentsWithGas.reduce<
    Record<string, { deploymentCount: number; networks: Record<string, boolean> }>
  >((memo, deployment) => {
    const source = readGasBudgetSource(deployment) || 'unknown';
    const current = memo[source] || {
      deploymentCount: 0,
      networks: {},
    };

    current.deploymentCount += 1;
    current.networks[deployment.network] = true;
    memo[source] = current;
    return memo;
  }, {});
  const bucketState = deploymentsWithGas.reduce<
    Record<string, { deploymentCount: number; networks: Record<string, boolean> }>
  >((memo, deployment) => {
    const bucket = classifyGasBucket(deployment);
    const current = memo[bucket] || {
      deploymentCount: 0,
      networks: {},
    };

    current.deploymentCount += 1;
    current.networks[deployment.network] = true;
    memo[bucket] = current;
    return memo;
  }, {});

  return {
    deploymentsWithGas: deploymentsWithGas.length,
    deploymentsWithOverrides: deploymentsWithGas.filter((deployment) => hasRequestedOverride(deployment)).length,
    estimatedGasDeployments: deploymentsWithGas.filter((deployment) => readGasBudgetSource(deployment) === 'estimate').length,
    elevatedGasDeployments: deploymentsWithGas.filter((deployment) => isElevatedGas(deployment)).length,
    averageGasPriceGwei: average(
      deploymentsWithGas
        .map((deployment) => parseGwei(deployment.gasPrice))
        .filter((value) => value !== null) as number[],
    ),
    attentionNetworks: Object.keys(networkState).filter((network) => {
      const state = networkState[network];
      return classifyGasAttention(state) !== 'steady';
    }).length,
    byNetwork: Object.keys(networkState)
      .sort()
      .map((network) => {
        const state = networkState[network];

        return {
          network,
          deploymentCount: state.deploymentCount,
          overrideCount: state.overrideCount,
          elevatedGasDeployments: state.elevatedGasDeployments,
          averageGasPriceGwei: average(state.gasPrices),
          attentionLevel: classifyGasAttention(state),
        };
      }),
    bySource: Object.keys(sourceState)
      .sort()
      .map((source) => ({
        source,
        deploymentCount: sourceState[source].deploymentCount,
        networks: Object.keys(sourceState[source].networks).sort(),
      })),
    buckets: Object.keys(bucketState)
      .sort()
      .map((bucket) => ({
        bucket,
        deploymentCount: bucketState[bucket].deploymentCount,
        networks: Object.keys(bucketState[bucket].networks).sort(),
      })),
  };
}

function hasRequestedOverride(deployment: DeploymentRequestEntity): boolean {
  return readRequestedGasPrice(deployment) !== null;
}

function isElevatedGas(deployment: DeploymentRequestEntity): boolean {
  const gasPrice = parseGwei(deployment.gasPrice);

  if (gasPrice === null) {
    return false;
  }

  return gasPrice >= 80;
}

function parseGwei(value: string | null): number | null {
  if (!value) {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed)) {
    return null;
  }

  return Math.round((parsed / 1000000000) * 10) / 10;
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function classifyGasAttention(state: {
  deploymentCount: number;
  overrideCount: number;
  elevatedGasDeployments: number;
  gasPrices: number[];
}): string {
  if (state.overrideCount >= 2 || state.elevatedGasDeployments >= 2) {
    return 'critical';
  }

  if (state.overrideCount > 0 || state.elevatedGasDeployments > 0) {
    return 'watch';
  }

  return 'steady';
}

function classifyGasBucket(deployment: DeploymentRequestEntity): string {
  if (hasRequestedOverride(deployment) && isElevatedGas(deployment)) {
    return 'override-elevated';
  }

  if (hasRequestedOverride(deployment)) {
    return 'override';
  }

  if (isElevatedGas(deployment)) {
    return 'estimated-elevated';
  }

  if (readGasBudgetSource(deployment) === 'retry-tune') {
    return 'retry-tuned';
  }

  return 'steady';
}
