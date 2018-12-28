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

## Timeline drill

1. Submit a staging deployment with a small constructor payload.
2. Approve it if your local policy requires approval.
3. Run the worker and capture the resulting audit timeline.
4. Compare the timeline output with the health snapshot to verify that phase names and steps match what Redis reports.
5. Repeat the same flow with a forced failure so the failure event appears in context after the ready and broadcast entries.

## Approval drill

1. Create a staging deployment and leave it pending without approving it yet.
2. Check `GET /deployments/approval-queue` to confirm the request appears with queue priority metadata.
3. Check `GET /deployments/:id/approval` to confirm the single-deployment snapshot agrees with the queue.
4. Approve the request and confirm the worker stops deferring it.
5. Repeat the drill with an intentionally expired request so the API reports `expired` instead of `pending`.
6. Record whether the queue priority changed before the approval actually expired.
7. Record whether a production request near expiry surfaced as `high` priority without becoming failed.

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

## Suggested operator sequence

1. Read the deployment summary first.
2. Check the health snapshot.
3. Inspect the nonce lease if the request ever became ready.
4. Open the recovery candidate list if the request looks stuck.
5. Use the timeline before opening the raw audit payloads.

## Local recovery drill

1. Start a deployment and let it reach `ready`.
2. Stop the worker before it writes a fresh heartbeat.
3. Wait until the request appears as a warning candidate.
4. Wait again until the request becomes critical.
5. Compare the timeline, health snapshot, and nonce lease output before manually recovering the request.

## What to record during drills

- whether the request had an active nonce lease when it first appeared as a warning candidate
- whether the timeline contained a `deployment.broadcasted` event before recovery
- whether the health snapshot still showed a fresh Redis phase even after the last worker heartbeat aged out
- whether recovery released both the broadcast lock and status snapshot before the next retry

## Expected local outcomes

- a healthy candidate should disappear from the stale list once the worker writes another heartbeat
- a warning candidate should still show enough context to avoid a blind retry
- a critical candidate should usually line up with either a dead worker or a deliberately paused drill
- the timeline should remain readable in chronological order even when failures and retries happen close together

## Decision log

- log why you chose to wait instead of recover when a request is only in warning state
- log whether nonce state influenced the choice to retry or recover
- log whether the timeline had enough context, or whether you had to fall back to raw audit payloads
- log whether the health snapshot and timeline agreed on the request phase at the time of the decision
- log whether the final outcome changed after the next worker poll
- log whether another local deployment was sharing the same wallet or testnet capacity during the drill
- log whether the request succeeded after a single intervention or needed another manual step
- log whether recovery candidate severity dropped after the intervention
- log whether the recorded notes would be understandable to the next person reviewing the drill
- log whether the drill suggested any documentation changes
- log the failure category and operator action shown in the deployment summary before deciding to retry

## Summary drill

1. Create one healthy deployment and one failed deployment.
2. Compare the summary rows and confirm the failed deployment includes failure guidance.
3. Confirm the healthy deployment keeps failure fields empty.
4. If signing occurred, confirm the digest fingerprint is visible without exposing raw signer payloads.
5. Record whether the summary alone was enough to decide the next operator action.

## Example summary comparison

```json
{
  "id": "dep-healthy",
  "status": "ready",
  "failureCategory": null,
  "failureOperatorAction": null,
  "digestFingerprint": "abc123def456"
}
```

```json
{
  "id": "dep-failed",
  "status": "failed",
  "failureCategory": "rpc",
  "failureOperatorAction": "inspect-rpc",
  "digestFingerprint": "abc123def456"
}
```

## How to read the comparison

- identical digest fingerprints usually mean the signing inputs stayed stable across retries
- a populated failure category with an empty digest fingerprint usually means signing never happened
- a healthy row with a digest fingerprint is normal if the request already reached signing but has not failed
- a failed row with `review-approval` should send the operator back to approval state before any retry

## Reporting drill

1. Seed at least one ready release, one pending approval, and one failed deployment.
2. Check `GET /deployments/release-readiness` to confirm the local release slice separates ready, blocked, and waiting approvals.
3. Check `GET /deployments/validation-drift` if you varied validation metadata across the same release.
4. Check `GET /deployments/approval-overrides` after recording one approved override with and without a reason.
5. Check `GET /deployments/completion-window` once at least one deployment has confirmed or failed with timestamps.
6. Check `GET /deployments/failure-escalation` after the failure drill so the operator actions line up with the raw deployment metadata.

## Reporting notes to capture

- whether production showed the same readiness or validation signals as staging
- whether any override approvals were missing an explanation
- whether completion timing depended more on environment or network in the local run
- whether failure escalation grouped the incident the same way the operator expected from the raw rows

## Rollback drills

- failures after approval should keep enough context to notify the approval chain about what was rolled back
- failures after broadcast should clear Redis snapshot state so the next retry does not inherit stale phase markers
- repeated failures should capture gas and retry context in the rollback plan so operators can tell whether the system is escalating correctly
- rollback summaries in failure metadata should show whether the incident requires chain follow-up or only internal cleanup steps
- rollbacks after signing should also record enough signer context to reconcile any abandoned KMS session or operator review trail
- signer reconciliation should stay optional because not every failed deployment leaves behind work that requires an explicit KMS or release audit follow-up
