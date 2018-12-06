import { buildGasVarianceSummary } from './gas-variance-summary';

describe('buildGasVarianceSummary', () => {
  it('summarizes gas overrides and elevated gas by network', () => {
    expect(
      buildGasVarianceSummary([
        {
          id: 'dep-1',
          network: 'mainnet',
          gasPrice: '90000000000',
          metadata: {
            gasBudgetSource: 'estimate',
            requestedGasPrice: '95000000000',
          },
        },
        {
          id: 'dep-2',
          network: 'mainnet',
          gasPrice: '45000000000',
          metadata: {
            gasBudgetSource: 'retry-tune',
          },
        },
        {
          id: 'dep-3',
          network: 'rinkeby',
          gasPrice: '12000000000',
          metadata: {
            gasBudgetSource: 'estimate',
          },
        },
      ] as any),
    ).toEqual({
      deploymentsWithGas: 3,
      deploymentsWithOverrides: 1,
      estimatedGasDeployments: 2,
      elevatedGasDeployments: 1,
      averageGasPriceGwei: 49,
      attentionNetworks: 1,
      byNetwork: [
        {
          network: 'mainnet',
          deploymentCount: 2,
          overrideCount: 1,
          elevatedGasDeployments: 1,
          averageGasPriceGwei: 67.5,
          attentionLevel: 'watch',
        },
        {
          network: 'rinkeby',
          deploymentCount: 1,
          overrideCount: 0,
          elevatedGasDeployments: 0,
          averageGasPriceGwei: 12,
          attentionLevel: 'steady',
        },
      ],
      bySource: [
        {
          source: 'estimate',
          deploymentCount: 2,
          networks: ['mainnet', 'rinkeby'],
        },
        {
          source: 'retry-tune',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
      ],
      buckets: [
        {
          bucket: 'override-elevated',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
        {
          bucket: 'retry-tuned',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
        {
          bucket: 'steady',
          deploymentCount: 1,
          networks: ['rinkeby'],
        },
      ],
    });
  });

  it('ignores deployments without usable gas prices', () => {
    expect(
      buildGasVarianceSummary([
        {
          id: 'dep-10',
          network: 'goerli',
          gasPrice: null,
          metadata: {
            gasBudgetSource: 'estimate',
          },
        },
        {
          id: 'dep-11',
          network: 'goerli',
          gasPrice: 'not-a-number',
          metadata: {},
        },
      ] as any),
    ).toEqual({
      deploymentsWithGas: 0,
      deploymentsWithOverrides: 0,
      estimatedGasDeployments: 0,
      elevatedGasDeployments: 0,
      averageGasPriceGwei: 0,
      attentionNetworks: 0,
      byNetwork: [],
      bySource: [],
      buckets: [],
    });
  });

  it('treats overrides and elevated gas independently', () => {
    expect(
      buildGasVarianceSummary([
        {
          id: 'dep-20',
          network: 'mainnet',
          gasPrice: '81000000000',
          metadata: {
            gasBudgetSource: 'estimate',
          },
        },
        {
          id: 'dep-21',
          network: 'mainnet',
          gasPrice: '79000000000',
          metadata: {
            gasBudgetSource: 'manual',
            requestedGasPrice: '79000000000',
          },
        },
      ] as any),
    ).toEqual({
      deploymentsWithGas: 2,
      deploymentsWithOverrides: 1,
      estimatedGasDeployments: 1,
      elevatedGasDeployments: 1,
      averageGasPriceGwei: 80,
      attentionNetworks: 1,
      byNetwork: [
        {
          network: 'mainnet',
          deploymentCount: 2,
          overrideCount: 1,
          elevatedGasDeployments: 1,
          averageGasPriceGwei: 80,
          attentionLevel: 'watch',
        },
      ],
      bySource: [
        {
          source: 'estimate',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
        {
          source: 'manual',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
      ],
      buckets: [
        {
          bucket: 'override',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
        {
          bucket: 'estimated-elevated',
          deploymentCount: 1,
          networks: ['mainnet'],
        },
      ],
    });
  });

  it('marks networks critical when elevated gas and overrides both accumulate', () => {
    expect(
      buildGasVarianceSummary([
        {
          id: 'dep-30',
          network: 'mainnet',
          gasPrice: '81000000000',
          metadata: {
            gasBudgetSource: 'manual',
            requestedGasPrice: '81000000000',
          },
        },
        {
          id: 'dep-31',
          network: 'mainnet',
          gasPrice: '91000000000',
          metadata: {
            gasBudgetSource: 'manual',
            requestedGasPrice: '91000000000',
          },
        },
      ] as any),
    ).toEqual({
      deploymentsWithGas: 2,
      deploymentsWithOverrides: 2,
      estimatedGasDeployments: 0,
      elevatedGasDeployments: 2,
      averageGasPriceGwei: 86,
      attentionNetworks: 1,
      byNetwork: [
        {
          network: 'mainnet',
          deploymentCount: 2,
          overrideCount: 2,
          elevatedGasDeployments: 2,
          averageGasPriceGwei: 86,
          attentionLevel: 'critical',
        },
      ],
      bySource: [
        {
          source: 'manual',
          deploymentCount: 2,
          networks: ['mainnet'],
        },
      ],
      buckets: [
        {
          bucket: 'override-elevated',
          deploymentCount: 2,
          networks: ['mainnet'],
        },
      ],
    });
  });
});
