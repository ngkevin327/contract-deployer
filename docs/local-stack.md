# Local Stack Notes

The local stack mirrors only the infrastructure pieces needed to develop orchestration logic.
It does not simulate mainnet latency, signer permissions, or production approval gates.

## What runs locally

- PostgreSQL stores deployment requests, nonce leases, and future audit rows.
- Redis holds coordination locks, ephemeral status snapshots, and worker heartbeats.
- The API container runs the NestJS app in watch mode for endpoint and service development.

## What stays external

- RPC endpoints can point at Ganache, Geth, or remote shared test nodes.
- KMS signing is stubbed in development through alias-based configuration.
- Manual approval workflows remain out of band until the admin surface is added.

## Expected workflow

1. Start the compose stack before running integration tests.
2. Submit a deployment request through the API.
3. Watch Redis and PostgreSQL state as the request transitions between stages.
4. Restart the API container to verify lease and retry handling survive restarts.

## Failure drills

- Stop Redis during a request to inspect lock reacquisition behavior.
- Restart PostgreSQL to verify startup failures are visible and fast.
- Remove local RPC connectivity to exercise retry and rollback handling.

## Recovery tuning

- `STALE_VALIDATION_THRESHOLD_MS` controls how long validation work may sit idle before recovery marks it failed.
- `STALE_READY_THRESHOLD_MS` covers requests that have reserved a nonce but have not yet started broadcasting.
- `STALE_BROADCAST_THRESHOLD_MS` allows a longer window for chain submission and confirmation polling.
- Redis status snapshots now preserve `claimed`, `ready`, `broadcasting`, and `confirmed` phases, so stale recovery can distinguish an idle worker from one that has already progressed.
