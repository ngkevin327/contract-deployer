import { WorkerDrainReport } from './worker-drain-report';

export interface WorkerDrainSummary {
  requested: number;
  accepted: number;
  deferred: number;
  skipped: number;
  acceptanceRate: number;
  deferredRate: number;
  dominantDisposition: 'accepted' | 'deferred' | 'skipped' | 'empty';
  requiresIntervention: boolean;
  buckets: Array<{
    bucket: string;
    deploymentCount: number;
    ids: string[];
  }>;
}

export function buildWorkerDrainSummary(report: WorkerDrainReport): WorkerDrainSummary {
  const requested = report.requested;
  const acceptanceRate = requested === 0
    ? 0
    : Math.round((report.accepted / requested) * 100);
  const deferredRate = requested === 0
    ? 0
    : Math.round((report.deferred / requested) * 100);
  const dominantDisposition = readDominantDisposition(report);

  return {
    requested,
    accepted: report.accepted,
    deferred: report.deferred,
    skipped: report.skipped,
    acceptanceRate,
    deferredRate,
    dominantDisposition,
    requiresIntervention: deferredRate >= 50 || (report.accepted === 0 && requested > 0),
    buckets: [
      {
        bucket: 'accepted',
        deploymentCount: report.accepted,
        ids: [...report.processedIds],
      },
      {
        bucket: 'deferred',
        deploymentCount: report.deferred,
        ids: [...report.deferredIds],
      },
      {
        bucket: 'skipped',
        deploymentCount: report.skipped,
        ids: [...report.skippedIds],
      },
    ].filter((bucket) => bucket.deploymentCount > 0 || requested === 0),
  };
}

function readDominantDisposition(
  report: WorkerDrainReport,
): WorkerDrainSummary['dominantDisposition'] {
  if (report.requested === 0) {
    return 'empty';
  }

  const counts: Array<{ bucket: WorkerDrainSummary['dominantDisposition']; count: number }> = [
    {
      bucket: 'accepted',
      count: report.accepted,
    },
    {
      bucket: 'deferred',
      count: report.deferred,
    },
    {
      bucket: 'skipped',
      count: report.skipped,
    },
  ];
  counts.sort((left, right) => {
    if (right.count !== left.count) {
      return right.count - left.count;
    }

    return left.bucket.localeCompare(right.bucket);
  });

  return counts[0].bucket;
}
