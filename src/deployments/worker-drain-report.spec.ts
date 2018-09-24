import { createWorkerDrainReport } from './worker-drain-report';

describe('WorkerDrainReport', () => {
  it('summarizes accepted, deferred, and skipped deployment ids', () => {
    expect(
      createWorkerDrainReport(
        4,
        ['dep-1', 'dep-2'],
        ['dep-3'],
        ['dep-4'],
      ),
    ).toEqual({
      requested: 4,
      accepted: 2,
      deferred: 1,
      skipped: 1,
      processedIds: ['dep-1', 'dep-2'],
      deferredIds: ['dep-3'],
      skippedIds: ['dep-4'],
    });
  });

  it('keeps an empty report well-formed', () => {
    expect(createWorkerDrainReport(0, [], [], [])).toEqual({
      requested: 0,
      accepted: 0,
      deferred: 0,
      skipped: 0,
      processedIds: [],
      deferredIds: [],
      skippedIds: [],
    });
  });
});
