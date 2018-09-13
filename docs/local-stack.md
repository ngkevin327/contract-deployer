# Local Stack Notes

The local stack mirrors only the infrastructure pieces needed to develop orchestration logic.
It does not simulate mainnet latency, signer permissions, or production approval gates.

## What runs locally

- PostgreSQL stores deployment requests, nonce leases, and future audit rows.
- Redis holds coordination locks, ephemeral status snapshots, and worker heartbeats.
- The API container runs the NestJS app in watch mode for endpoint and service development.
- Worker polling defaults now assume a separate worker process, even if local teams still run everything in one container while iterating.

## What stays external

- RPC endpoints can point at Ganache, Geth, or remote shared test nodes.
- KMS signing is stubbed in development through alias-based configuration.
- Manual approval workflows remain out of band until the admin surface is added.

## Expected workflow

1. Start the compose stack before running integration tests.
2. Submit a deployment request through the API.
3. Start `npm run start:worker` if you want to exercise queue draining outside the API process.
4. Watch Redis and PostgreSQL state as the request transitions between stages.
5. Restart the API container to verify lease and retry handling survive restarts.

## Failure drills

- Stop Redis during a request to inspect lock reacquisition behavior.
- Restart PostgreSQL to verify startup failures are visible and fast.
- Remove local RPC connectivity to exercise retry and rollback handling.

## Recovery tuning

- `STALE_VALIDATION_THRESHOLD_MS` controls how long validation work may sit idle before recovery marks it failed.
- `STALE_READY_THRESHOLD_MS` covers requests that have reserved a nonce but have not yet started broadcasting.
- `STALE_BROADCAST_THRESHOLD_MS` allows a longer window for chain submission and confirmation polling.
- `WORKER_POLL_INTERVAL_MS` should remain comfortably below `STALE_READY_THRESHOLD_MS` so queue drain timing does not look like a stuck worker.
- `WORKER_RETRY_DELAY_MS` is intentionally short because the worker already escalates permanent issues into the failure path after a small number of attempts.
- Redis status snapshots now preserve `claimed`, `ready`, `broadcasting`, and `confirmed` phases, so stale recovery can distinguish an idle worker from one that has already progressed.
- Ready requests with a fresh `claimed` snapshot are now treated as active while a worker is still warming up, but once the claim heartbeat ages out they fail normally.
- Broadcasting requests can also stay live briefly from a recent `broadcastedAt` snapshot, even if the last worker heartbeat falls behind during network submission.
- recovery candidate scans should mark requests without any heartbeat as critical because that usually means the worker never reached the stage or died before first contact.
- a warning candidate means the heartbeat just crossed the threshold and is worth a quick operator look before forcing recovery.
- local drills should capture at least one healthy, one warning, and one critical candidate so the operator surface can be validated against realistic incident states.

## Rollback drills

- failures after approval should keep enough context to notify the approval chain about what was rolled back
- failures after broadcast should clear Redis snapshot state so the next retry does not inherit stale phase markers
- repeated failures should capture gas and retry context in the rollback plan so operators can tell whether the system is escalating correctly
