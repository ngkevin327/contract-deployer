import { ConfigService } from '@nestjs/config';
import { DeploymentEnvironment, TargetNetwork } from './dto/create-deployment-request.dto';
import { GasPolicy } from './gas-policy';

describe('GasPolicy', () => {
  const configService = {
    get: jest.fn().mockReturnValue({
      mainnet: {
        gasPriceCapGwei: 120,
        gasBumpPercent: 15,
      },
      rinkeby: {
        gasPriceCapGwei: 20,
        gasBumpPercent: 10,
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
});
