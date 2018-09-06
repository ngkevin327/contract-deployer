import { registerAs } from '@nestjs/config';

export default registerAs('environmentPolicy', () => ({
  development: {
    allowMainnet: false,
    requireManualApproval: false,
    rollbackOnFailure: false,
    auditBroadcasts: false,
    allowConcurrentDeployments: true,
    approvalWindowMinutes: 15,
  },
  staging: {
    allowMainnet: false,
    requireManualApproval: true,
    rollbackOnFailure: true,
    auditBroadcasts: true,
    allowConcurrentDeployments: true,
    approvalWindowMinutes: 45,
  },
  production: {
    allowMainnet: true,
    requireManualApproval: true,
    rollbackOnFailure: true,
    auditBroadcasts: true,
    allowConcurrentDeployments: false,
    approvalWindowMinutes: 20,
  },
}));
