export interface WorkerDrainReport {
  requested: number;
  accepted: number;
  deferred: number;
  skipped: number;
  processedIds: string[];
  deferredIds: string[];
  skippedIds: string[];
}

export function createWorkerDrainReport(
  requested: number,
  processedIds: string[],
  deferredIds: string[],
  skippedIds: string[],
): WorkerDrainReport {
  return {
    requested,
    accepted: processedIds.length,
    deferred: deferredIds.length,
    skipped: skippedIds.length,
    processedIds,
    deferredIds,
    skippedIds,
  };
}
