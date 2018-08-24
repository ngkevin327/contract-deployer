import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';

export interface GasBudget {
  gasLimit: string;
  gasPrice: string;
  source: 'network-default' | 'manual-override' | 'production-buffer' | 'retry-bump';
}

interface NetworkGasConfig {
  gasPriceCapGwei?: number;
  minGasPriceGwei?: number;
  gasBumpPercent?: number;
  retryGasBumpPercent?: number;
  retryLimitBumpPercent?: number;
}

@Injectable()
export class GasPolicy {
  constructor(private readonly configService: ConfigService) {}

  estimate(
    network: TargetNetwork,
    environment: DeploymentEnvironment,
    constructorArgs: Record<string, unknown>,
  ): GasBudget {
    const selected = this.getNetworkConfig(network);
    const argCount = Object.keys(constructorArgs || {}).length;
    const baseLimit = 180000 + (argCount * 25000);
    const gasPriceCap = Number(selected.gasPriceCapGwei || 25);
    const gasBumpPercent = Number(selected.gasBumpPercent || 10);

    if (environment === DeploymentEnvironment.Production) {
      return {
        gasLimit: String(Math.round(baseLimit * 1.2)),
        gasPrice: String(Math.round(gasPriceCap * (100 + gasBumpPercent) / 100)),
        source: 'production-buffer',
      };
    }

    return {
      gasLimit: String(baseLimit),
      gasPrice: String(gasPriceCap),
      source: 'network-default',
    };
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
    const adjustedGasLimit = Math.round(
      baseGasLimit * (100 + (retryLimitBumpPercent * attemptMultiplier)) / 100,
    );

    return {
      gasLimit: String(adjustedGasLimit),
      gasPrice: String(Math.max(adjustedGasPrice, gasPriceFloor)),
      source: 'retry-bump',
    };
  }

  private getNetworkConfig(network: TargetNetwork): NetworkGasConfig {
    const networkConfig = this.configService.get<Record<string, NetworkGasConfig>>('network') || {};

    return networkConfig[network] || {};
  }
}
