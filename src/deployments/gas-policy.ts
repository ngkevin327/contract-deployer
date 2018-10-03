import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';

export interface GasBudget {
  gasLimit: string;
  gasPrice: string;
  source: 'network-default' | 'manual-override' | 'production-buffer' | 'retry-bump' | 'retry-dampened';
}

interface NetworkGasConfig {
  gasPriceCapGwei?: number;
  minGasPriceGwei?: number;
  gasBumpPercent?: number;
  retryGasBumpPercent?: number;
  retryLimitBumpPercent?: number;
  retryBurstThreshold?: number;
  retryBurstCapPercent?: number;
}

@Injectable()
export class GasPolicy {
  constructor(private readonly configService: ConfigService) {}

  estimate(
    network: TargetNetwork,
    environment: DeploymentEnvironment,
    constructorArgs: Record<string, unknown>,
    overrides?: Partial<Pick<GasBudget, 'gasLimit' | 'gasPrice'>>,
  ): GasBudget {
    const selected = this.getNetworkConfig(network);
    const argCount = Object.keys(constructorArgs || {}).length;
    const baseLimit = 180000 + (argCount * 25000);
    const gasPriceCap = Number(selected.gasPriceCapGwei || 25);
    const gasBumpPercent = Number(selected.gasBumpPercent || 10);

    const baseline = environment === DeploymentEnvironment.Production
      ? {
        gasLimit: String(Math.round(baseLimit * 1.2)),
        gasPrice: String(Math.round(gasPriceCap * (100 + gasBumpPercent) / 100)),
        source: 'production-buffer',
      }
      : {
        gasLimit: String(baseLimit),
        gasPrice: String(gasPriceCap),
        source: 'network-default',
      };

    return this.applyOverrides(baseline, selected, overrides);
  }

  tuneForRetry(
    network: TargetNetwork,
    environment: DeploymentEnvironment,
    attemptCount: number,
    constructorArgs: Record<string, unknown>,
    currentBudget?: Pick<GasBudget, 'gasLimit' | 'gasPrice'>,
  ): GasBudget {
    const baseline = this.estimate(network, environment, constructorArgs);
    const selected = this.getNetworkConfig(network);
    const retryGasBumpPercent = Number(selected.retryGasBumpPercent || 15);
    const retryLimitBumpPercent = Number(selected.retryLimitBumpPercent || 8);
    const gasPriceCap = Number(selected.gasPriceCapGwei || baseline.gasPrice);
    const gasPriceFloor = Number(selected.minGasPriceGwei || baseline.gasPrice);
    const retryBurstThreshold = Number(selected.retryBurstThreshold || 3);
    const retryBurstCapPercent = Number(selected.retryBurstCapPercent || 90);
    const baseGasPrice = Math.max(
      Number(currentBudget && currentBudget.gasPrice ? currentBudget.gasPrice : baseline.gasPrice),
      gasPriceFloor,
    );
    const baseGasLimit = Math.max(
      Number(currentBudget && currentBudget.gasLimit ? currentBudget.gasLimit : baseline.gasLimit),
      Number(baseline.gasLimit),
    );
    const attemptMultiplier = Math.max(attemptCount - 1, 1);
    const adjustedGasPrice = Math.min(
      Math.round(baseGasPrice * (100 + (retryGasBumpPercent * attemptMultiplier)) / 100),
      gasPriceCap,
    );
    const dampenedCap = Math.round(gasPriceCap * retryBurstCapPercent / 100);
    const shouldDampen = attemptCount >= retryBurstThreshold && adjustedGasPrice >= dampenedCap;
    const adjustedGasLimit = Math.round(
      baseGasLimit * (100 + (retryLimitBumpPercent * attemptMultiplier)) / 100,
    );

    return {
      gasLimit: String(adjustedGasLimit),
      gasPrice: String(
        Math.max(
          shouldDampen ? dampenedCap : adjustedGasPrice,
          gasPriceFloor,
        ),
      ),
      source: shouldDampen ? 'retry-dampened' : 'retry-bump',
    };
  }

  private getNetworkConfig(network: TargetNetwork): NetworkGasConfig {
    const networkConfig = this.configService.get<Record<string, NetworkGasConfig>>('network') || {};

    return networkConfig[network] || {};
  }

  private applyOverrides(
    baseline: GasBudget,
    networkConfig: NetworkGasConfig,
    overrides?: Partial<Pick<GasBudget, 'gasLimit' | 'gasPrice'>>,
  ): GasBudget {
    if (!overrides || (!overrides.gasLimit && !overrides.gasPrice)) {
      return baseline;
    }

    const gasPriceCap = Number(networkConfig.gasPriceCapGwei || baseline.gasPrice);
    const gasPriceFloor = Number(networkConfig.minGasPriceGwei || baseline.gasPrice);
    const requestedGasPrice = overrides.gasPrice ? Number(overrides.gasPrice) : Number(baseline.gasPrice);
    const requestedGasLimit = overrides.gasLimit ? Number(overrides.gasLimit) : Number(baseline.gasLimit);

    return {
      gasLimit: String(Math.max(requestedGasLimit, Number(baseline.gasLimit))),
      gasPrice: String(
        Math.min(
          Math.max(requestedGasPrice, gasPriceFloor),
          gasPriceCap,
        ),
      ),
      source: 'manual-override',
    };
  }
}
