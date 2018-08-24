import { registerAs } from '@nestjs/config';

const buildDefaults = () => ({
  confirmations: 2,
  gasPriceCapGwei: 30,
  minGasPriceGwei: 5,
  blockTimeSeconds: 15,
  reserveNonceLeaseSeconds: 45,
  gasBumpPercent: 12,
  retryGasBumpPercent: 18,
  retryLimitBumpPercent: 8,
  maxPendingTransactions: 4,
});

export default registerAs('network', () => ({
  mainnet: {
    rpcUrl: process.env.MAINNET_RPC_URL || '',
    confirmations: process.env.MAINNET_CONFIRMATIONS ? Number(process.env.MAINNET_CONFIRMATIONS) : 8,
    gasPriceCapGwei: process.env.MAINNET_GAS_CAP_GWEI ? Number(process.env.MAINNET_GAS_CAP_GWEI) : 120,
    minGasPriceGwei: 40,
    blockTimeSeconds: 14,
    reserveNonceLeaseSeconds: 60,
    gasBumpPercent: 15,
    retryGasBumpPercent: 12,
    retryLimitBumpPercent: 10,
    maxPendingTransactions: 8,
  },
  rinkeby: {
    rpcUrl: process.env.RINKEBY_RPC_URL || '',
    ...buildDefaults(),
  },
  kovan: {
    rpcUrl: process.env.KOVAN_RPC_URL || '',
    confirmations: 3,
    gasPriceCapGwei: 40,
    minGasPriceGwei: 6,
    blockTimeSeconds: 4,
    reserveNonceLeaseSeconds: 45,
    gasBumpPercent: 10,
    retryGasBumpPercent: 15,
    retryLimitBumpPercent: 7,
    maxPendingTransactions: 5,
  },
}));
