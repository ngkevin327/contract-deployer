import { buildWorkerCapacitySummary } from './worker-capacity-summary';

describe('buildWorkerCapacitySummary', () => {
  it('summarizes pending worker capacity by environment', () => {
    expect(
      buildWorkerCapacitySummary([
        {
          status: 'pending',
          environment: 'production',
          network: 'mainnet',
          attemptCount: 1,
          metadata: {
            approvalStatus: 'approved',
          },
        },
        {
          status: 'pending',
          environment: 'production',
          network: 'mainnet',
          attemptCount: 0,
          metadata: {
            approvalStatus: 'pending',
          },
        },
        {
          status: 'pending',
          environment: 'staging',
          network: 'rinkeby',
          attemptCount: 0,
          metadata: {
            approvalStatus: 'approved',
          },
        },
      ] as any),
    ).toEqual({
      pendingDeployments: 3,
      readyForWorker: 2,
      waitingForApproval: 1,
      activeRetries: 1,
      productionReadyForWorker: 1,
      byEnvironment: [
        {
          environment: 'production',
          pendingDeployments: 2,
          readyForWorker: 1,
          waitingForApproval: 1,
          activeRetries: 1,
          attentionLevel: 'approval-bound',
        },
        {
          environment: 'staging',
          pendingDeployments: 1,
          readyForWorker: 1,
          waitingForApproval: 0,
          activeRetries: 0,
          attentionLevel: 'drainable',
        },
      ],
      byNetwork: [
        {
          network: 'mainnet',
          pendingDeployments: 2,
          readyForWorker: 1,
          waitingForApproval: 1,
        },
        {
          network: 'rinkeby',
          pendingDeployments: 1,
          readyForWorker: 1,
          waitingForApproval: 0,
        },
      ],
      buckets: [
        {
          bucket: 'approval-bound',
          deploymentCount: 2,
          environments: ['production'],
        },
        {
          bucket: 'drainable',
          deploymentCount: 1,
          environments: ['staging'],
        },
      ],
    });
  });

  it('returns idle capacity when nothing is pending', () => {
    expect(
      buildWorkerCapacitySummary([
        {
          status: 'ready',
          environment: 'production',
          attemptCount: 0,
          metadata: {},
        },
      ] as any),
    ).toEqual({
      pendingDeployments: 0,
      readyForWorker: 0,
      waitingForApproval: 0,
      activeRetries: 0,
      productionReadyForWorker: 0,
      byEnvironment: [],
      byNetwork: [],
      buckets: [],
    });
  });
});
