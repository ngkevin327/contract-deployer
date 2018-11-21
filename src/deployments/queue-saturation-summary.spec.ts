import { buildQueueSaturationSummary } from './queue-saturation-summary';

describe('buildQueueSaturationSummary', () => {
  it('summarizes active queue utilization by environment', () => {
    expect(
      buildQueueSaturationSummary([
        {
          id: 'dep-1',
          environment: 'production',
          status: 'pending',
        },
        {
          id: 'dep-2',
          environment: 'production',
          status: 'ready',
        },
        {
          id: 'dep-3',
          environment: 'production',
          status: 'broadcasting',
        },
        {
          id: 'dep-4',
          environment: 'staging',
          status: 'confirming',
        },
        {
          id: 'dep-5',
          environment: 'staging',
          status: 'failed',
        },
      ] as any),
    ).toEqual({
      activeDeployments: 4,
      pendingDeployments: 1,
      readyDeployments: 1,
      broadcastingDeployments: 1,
      byEnvironment: [
        {
          environment: 'production',
          activeDeployments: 3,
          pendingDeployments: 1,
          readyDeployments: 1,
          broadcastingDeployments: 1,
          utilization: 67,
        },
        {
          environment: 'staging',
          activeDeployments: 1,
          pendingDeployments: 0,
          readyDeployments: 0,
          broadcastingDeployments: 0,
          utilization: 0,
        },
      ],
      buckets: [
        {
          bucket: 'broadcasting',
          deploymentCount: 1,
          environments: ['production'],
        },
        {
          bucket: 'executing',
          deploymentCount: 1,
          environments: ['staging'],
        },
        {
          bucket: 'inactive',
          deploymentCount: 1,
          environments: ['staging'],
        },
        {
          bucket: 'pending',
          deploymentCount: 1,
          environments: ['production'],
        },
        {
          bucket: 'queueing',
          deploymentCount: 1,
          environments: ['production'],
        },
      ],
    });
  });
});
