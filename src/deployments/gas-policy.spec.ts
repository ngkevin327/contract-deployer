import { ConfigService } from '@nestjs/config';
import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';
import { GasPolicy } from './gas-policy';

describe('GasPolicy', () => {
  const configService = {
    get: jest.fn().mockReturnValue({
      mainnet: {
        gasPriceCapGwei: 120,
        minGasPriceGwei: 40,
        gasBumpPercent: 15,
        retryGasBumpPercent: 12,
        retryLimitBumpPercent: 10,
        retryBurstThreshold: 3,
        retryBurstCapPercent: 90,
      },
      rinkeby: {
        gasPriceCapGwei: 20,
        minGasPriceGwei: 5,
        gasBumpPercent: 10,
        retryGasBumpPercent: 18,
        retryLimitBumpPercent: 8,
        retryBurstThreshold: 4,
        retryBurstCapPercent: 100,
      },
    }),
  } as unknown as ConfigService;

  it('uses default network limits for non-production requests', () => {
    const policy = new GasPolicy(configService);

    expect(
      policy.estimate(TargetNetwork.Rinkeby, DeploymentEnvironment.Staging, {
        owner: '0x1',
        guardian: '0x2',
      }),
    ).toEqual({
      gasLimit: '230000',
      gasPrice: '20',
      source: 'network-default',
    });
  });

  it('adds a production headroom buffer for mainnet', () => {
    const policy = new GasPolicy(configService);

    expect(
      policy.estimate(TargetNetwork.Mainnet, DeploymentEnvironment.Production, {
        owner: '0x1',
      }),
    ).toEqual({
      gasLimit: '246000',
      gasPrice: '138',
      source: 'production-buffer',
    });
  });

  it('accepts bounded manual overrides for request intake', () => {
    const policy = new GasPolicy(configService);

    expect(
      policy.estimate(
        TargetNetwork.Rinkeby,
        DeploymentEnvironment.Staging,
        {
          owner: '0x1',
        },
        {
          gasLimit: '280000',
          gasPrice: '12',
        },
      ),
    ).toEqual({
      gasLimit: '280000',
      gasPrice: '12',
      source: 'manual-override',
    });
  });

  it('clips manual overrides to the configured floor and cap', () => {
    const policy = new GasPolicy(configService);

    expect(
      policy.estimate(
        TargetNetwork.Mainnet,
        DeploymentEnvironment.Production,
        {
          owner: '0x1',
        },
        {
          gasLimit: '100000',
          gasPrice: '500',
        },
      ),
    ).toEqual({
      gasLimit: '246000',
      gasPrice: '120',
      source: 'manual-override',
    });
  });

  it('bumps retry gas budgets while respecting the configured network cap', () => {
    const policy = new GasPolicy(configService);

    expect(
      policy.tuneForRetry(
        TargetNetwork.Rinkeby,
        DeploymentEnvironment.Staging,
        2,
        {
          owner: '0x1',
        },
        {
          gasLimit: '205000',
          gasPrice: '18',
        },
      ),
    ).toEqual({
      gasLimit: '221400',
      gasPrice: '20',
      source: 'retry-bump',
    });
  });

  it('uses the configured gas floor when retrying with a stale low price', () => {
    const policy = new GasPolicy(configService);

    expect(
      policy.tuneForRetry(
        TargetNetwork.Mainnet,
        DeploymentEnvironment.Production,
        3,
        {
          owner: '0x1',
        },
        {
          gasLimit: '246000',
          gasPrice: '12',
        },
      ),
    ).toEqual({
      gasLimit: '295200',
      gasPrice: '50',
      source: 'retry-bump',
    });
  });

  it('dampens repeated mainnet retries before they sit on the hard cap', () => {
    const policy = new GasPolicy(configService);

    expect(
      policy.tuneForRetry(
        TargetNetwork.Mainnet,
        DeploymentEnvironment.Production,
        4,
        {
          owner: '0x1',
        },
        {
          gasLimit: '246000',
          gasPrice: '110',
        },
      ),
    ).toEqual({
      gasLimit: '319800',
      gasPrice: '108',
      source: 'retry-dampened',
    });
  });

  it('keeps testnet retries on the normal retry bump path', () => {
    const policy = new GasPolicy(configService);

    expect(
      policy.tuneForRetry(
        TargetNetwork.Rinkeby,
        DeploymentEnvironment.Staging,
        4,
        {
          owner: '0x1',
        },
        {
          gasLimit: '205000',
          gasPrice: '18',
        },
      ),
    ).toEqual({
      gasLimit: '254200',
      gasPrice: '20',
      source: 'retry-bump',
    });
  });
});
