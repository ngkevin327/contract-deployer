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
      validatingDeployments: 0,
      confirmingDeployments: 1,
      overloadedEnvironments: 0,
      watchEnvironments: 0,
      byEnvironment: [
        {
          environment: 'production',
          activeDeployments: 3,
          pendingDeployments: 1,
          readyDeployments: 1,
          broadcastingDeployments: 1,
          validatingDeployments: 0,
          confirmingDeployments: 0,
          utilization: 67,
          saturation: 'busy',
        },
        {
          environment: 'staging',
          activeDeployments: 1,
          pendingDeployments: 0,
          readyDeployments: 0,
          broadcastingDeployments: 0,
          validatingDeployments: 0,
          confirmingDeployments: 1,
          utilization: 0,
          saturation: 'steady',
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

  it('marks overloaded environments when queueing pressure is sustained', () => {
    expect(
      buildQueueSaturationSummary([
        {
          id: 'dep-10',
          environment: 'production',
          status: 'pending',
        },
        {
          id: 'dep-11',
          environment: 'production',
          status: 'pending',
        },
        {
          id: 'dep-12',
          environment: 'production',
          status: 'pending',
        },
        {
          id: 'dep-13',
          environment: 'production',
          status: 'broadcasting',
        },
        {
          id: 'dep-14',
          environment: 'production',
          status: 'ready',
        },
        {
          id: 'dep-15',
          environment: 'staging',
          status: 'validating',
        },
        {
          id: 'dep-16',
          environment: 'staging',
          status: 'validating',
        },
      ] as any),
    ).toEqual({
      activeDeployments: 7,
      pendingDeployments: 3,
      readyDeployments: 1,
      broadcastingDeployments: 1,
      validatingDeployments: 2,
      confirmingDeployments: 0,
      overloadedEnvironments: 1,
      watchEnvironments: 0,
      byEnvironment: [
        {
          environment: 'production',
          activeDeployments: 5,
          pendingDeployments: 3,
          readyDeployments: 1,
          broadcastingDeployments: 1,
          validatingDeployments: 0,
          confirmingDeployments: 0,
          utilization: 40,
          saturation: 'overloaded',
        },
        {
          environment: 'staging',
          activeDeployments: 2,
          pendingDeployments: 0,
          readyDeployments: 0,
          broadcastingDeployments: 0,
          validatingDeployments: 2,
          confirmingDeployments: 0,
          utilization: 0,
          saturation: 'busy',
        },
      ],
      buckets: [
        {
          bucket: 'broadcasting',
          deploymentCount: 1,
          environments: ['production'],
        },
        {
          bucket: 'pending',
          deploymentCount: 3,
          environments: ['production'],
        },
        {
          bucket: 'queueing',
          deploymentCount: 1,
          environments: ['production'],
        },
        {
          bucket: 'validating',
          deploymentCount: 2,
          environments: ['staging'],
        },
      ],
    });
  });

  it('marks environments for watch when confirmation work accumulates', () => {
    expect(
      buildQueueSaturationSummary([
        {
          id: 'dep-20',
          environment: 'production',
          status: 'confirming',
        },
        {
          id: 'dep-21',
          environment: 'production',
          status: 'confirming',
        },
      ] as any),
    ).toEqual({
      activeDeployments: 2,
      pendingDeployments: 0,
      readyDeployments: 0,
      broadcastingDeployments: 0,
      validatingDeployments: 0,
      confirmingDeployments: 2,
      overloadedEnvironments: 0,
      watchEnvironments: 1,
      byEnvironment: [
        {
          environment: 'production',
          activeDeployments: 2,
          pendingDeployments: 0,
          readyDeployments: 0,
          broadcastingDeployments: 0,
          validatingDeployments: 0,
          confirmingDeployments: 2,
          utilization: 0,
          saturation: 'watch',
        },
      ],
      buckets: [
        {
          bucket: 'executing',
          deploymentCount: 2,
          environments: ['production'],
        },
      ],
    });
  });
});
