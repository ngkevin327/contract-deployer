import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';

export interface GasBudget {
  gasLimit: string;
  gasPrice: string;
  source: 'network-default' | 'manual-override' | 'production-buffer';
}

@Injectable()
export class GasPolicy {
  constructor(private readonly configService: ConfigService) {}

  estimate(
    network: TargetNetwork,
    environment: DeploymentEnvironment,
    constructorArgs: Record<string, unknown>,
  ): GasBudget {
    const networkConfig = this.configService.get<Record<string, Record<string, number>>>('network') || {};
    const selected = networkConfig[network] || {};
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
}
