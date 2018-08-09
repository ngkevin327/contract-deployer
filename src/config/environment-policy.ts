import { registerAs } from '@nestjs/config';

export default registerAs('environmentPolicy', () => ({
  development: {
    allowMainnet: false,
    requireManualApproval: false,
    rollbackOnFailure: false,
    auditBroadcasts: false,
    allowConcurrentDeployments: true,
  },
  staging: {
    allowMainnet: false,
    requireManualApproval: true,
    rollbackOnFailure: true,
    auditBroadcasts: true,
    allowConcurrentDeployments: true,
  },
  production: {
    allowMainnet: true,
    requireManualApproval: true,
    rollbackOnFailure: true,
    auditBroadcasts: true,
    allowConcurrentDeployments: false,
  },
}));
