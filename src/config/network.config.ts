import { registerAs } from '@nestjs/config';

const buildDefaults = () => ({
  confirmations: 2,
  gasPriceCapGwei: 30,
  blockTimeSeconds: 15,
  reserveNonceLeaseSeconds: 45,
  gasBumpPercent: 12,
  maxPendingTransactions: 4,
});

export default registerAs('network', () => ({
  mainnet: {
    rpcUrl: process.env.MAINNET_RPC_URL || '',
    confirmations: process.env.MAINNET_CONFIRMATIONS ? Number(process.env.MAINNET_CONFIRMATIONS) : 8,
    gasPriceCapGwei: process.env.MAINNET_GAS_CAP_GWEI ? Number(process.env.MAINNET_GAS_CAP_GWEI) : 120,
    blockTimeSeconds: 14,
    reserveNonceLeaseSeconds: 60,
    gasBumpPercent: 15,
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
    blockTimeSeconds: 4,
    reserveNonceLeaseSeconds: 45,
    gasBumpPercent: 10,
    maxPendingTransactions: 5,
  },
}));
