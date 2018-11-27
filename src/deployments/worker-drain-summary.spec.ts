import { buildWorkerDrainSummary } from './worker-drain-summary';

describe('buildWorkerDrainSummary', () => {
  it('turns worker drain output into an operator-facing summary', () => {
    expect(
      buildWorkerDrainSummary({
        requested: 5,
        accepted: 2,
        deferred: 2,
        skipped: 1,
        processedIds: ['dep-1', 'dep-2'],
        deferredIds: ['dep-3', 'dep-4'],
        skippedIds: ['dep-5'],
      }),
    ).toEqual({
      requested: 5,
      accepted: 2,
      deferred: 2,
      skipped: 1,
      acceptanceRate: 40,
      deferredRate: 40,
      dominantDisposition: 'accepted',
      requiresIntervention: false,
      buckets: [
        {
          bucket: 'accepted',
          deploymentCount: 2,
          ids: ['dep-1', 'dep-2'],
        },
        {
          bucket: 'deferred',
          deploymentCount: 2,
          ids: ['dep-3', 'dep-4'],
        },
        {
          bucket: 'skipped',
          deploymentCount: 1,
          ids: ['dep-5'],
        },
      ],
    });
  });

  it('flags the queue when deferrals dominate the drain attempt', () => {
    expect(
      buildWorkerDrainSummary({
        requested: 4,
        accepted: 0,
        deferred: 3,
        skipped: 1,
        processedIds: [],
        deferredIds: ['dep-10', 'dep-11', 'dep-12'],
        skippedIds: ['dep-13'],
      }),
    ).toEqual({
      requested: 4,
      accepted: 0,
      deferred: 3,
      skipped: 1,
      acceptanceRate: 0,
      deferredRate: 75,
      dominantDisposition: 'deferred',
      requiresIntervention: true,
      buckets: [
        {
          bucket: 'accepted',
          deploymentCount: 0,
          ids: [],
        },
        {
          bucket: 'deferred',
          deploymentCount: 3,
          ids: ['dep-10', 'dep-11', 'dep-12'],
        },
        {
          bucket: 'skipped',
          deploymentCount: 1,
          ids: ['dep-13'],
        },
      ],
    });
  });

  it('keeps an empty drain window explicit for dashboards', () => {
    expect(
      buildWorkerDrainSummary({
        requested: 0,
        accepted: 0,
        deferred: 0,
        skipped: 0,
        processedIds: [],
        deferredIds: [],
        skippedIds: [],
      }),
    ).toEqual({
      requested: 0,
      accepted: 0,
      deferred: 0,
      skipped: 0,
      acceptanceRate: 0,
      deferredRate: 0,
      dominantDisposition: 'empty',
      requiresIntervention: false,
      buckets: [
        {
          bucket: 'accepted',
          deploymentCount: 0,
          ids: [],
        },
        {
          bucket: 'deferred',
          deploymentCount: 0,
          ids: [],
        },
        {
          bucket: 'skipped',
          deploymentCount: 0,
          ids: [],
        },
      ],
    });
  });
});
