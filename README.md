# Deployment Orchestrator

Deployment Orchestrator manages contract deployment requests across multiple networks and
execution environments. The service tracks the lifecycle of each deployment, reserves nonce
capacity for concurrent requests, estimates gas with network-specific policies, and signs
transactions through AWS KMS backed keys.

## Core responsibilities

- accept deployment jobs from internal platform teams
- coordinate retries and rollbacks when chain operations fail
- expose deployment state for downstream release tooling
- isolate network credentials and signing material from application workers
- support staging, pre-production, and production environments with shared code

## Runtime shape

- NestJS application for API and background orchestration
- PostgreSQL for durable deployment state and audit records
- Redis for queueing, reservation leases, and transient coordination
- Docker Compose for local integration environments
- AWS KMS for transaction signing and key policy separation

## Configuration notes

- `runtime.*` holds worker concurrency, retry, and timeout budgets
- `network.*` maps supported chains to RPC, confirmation, and nonce lease policies
- `environmentPolicy.*` controls which environments may deploy to each network tier
- local developers should wire only test networks; production RPC values live in secrets
- application defaults are conservative so new environments do not silently deploy on mainnet
- staging approvals stay open longer than production because smoke deploys tend to queue behind shared testnet RPC capacity
- production approvals expire faster so a stale approval cannot accidentally clear a later release train
- intake metadata should keep both the requested gas overrides and the final budget source so operators can tell when a cap or floor changed the submitted value

## Example local environment

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=deployments
WORKER_CONCURRENCY=4
WORKER_RETRY_LIMIT=3
WORKER_RETRY_DELAY_MS=2500
WORKER_POLL_INTERVAL_MS=15000
MAX_DEPLOYMENT_ATTEMPTS=4
RETRY_BASE_DELAY_MS=15000
ROLLBACK_TIMEOUT_MS=120000
STALE_VALIDATION_THRESHOLD_MS=60000
STALE_READY_THRESHOLD_MS=90000
STALE_BROADCAST_THRESHOLD_MS=180000
RINKEBY_RPC_URL=http://localhost:8545
KOVAN_RPC_URL=http://localhost:8546
MAINNET_CONFIRMATIONS=8
MAINNET_GAS_CAP_GWEI=120
```

These values are enough to start the API locally without wiring real signing material.
The service still needs environment-specific approval and signing providers before it can
progress a request past the preflight stages in higher environments.

## Worker defaults

- `WORKER_CONCURRENCY` should roughly match the nonce capacity available on the target network tier.
- `WORKER_RETRY_LIMIT` and `WORKER_RETRY_DELAY_MS` are meant for transient Redis or RPC turbulence, not for permanent validation failures.
- `WORKER_POLL_INTERVAL_MS` should stay below the stale ready threshold so queued requests do not wait longer than recovery expects.
- stale thresholds should move together when operators change them, otherwise recovery will classify a healthy request as idle.
- the worker now traps `SIGINT` and `SIGTERM` so local shutdown does not abandon an in-flight drain halfway through nonce reservation or approval checks.
- duplicate picks for the same deployment id are dropped inside the worker process before they can compete for the same request.
- requests that still have a live approval window should be deferred by the worker rather than marked failed, otherwise the failure queue becomes a proxy for release coordination.
- expired approvals should continue into the normal failure path so operators get a clear signal that the request needs manual attention or re-approval.
- development requests should skip the approval deferral check entirely because they are intentionally self-serve.
- worker drain inspection should report how many requests are actionable versus merely deferred so concurrency tuning does not confuse release approvals with worker saturation.

## Approval policy guide

- `development` requests do not require manual approval and should never route to mainnet.
- `staging` keeps approvals open longer because smoke deploys are commonly queued behind shared testnet dependencies.
- `production` approvals expire faster and disallow concurrent deployment windows so a single release train owns the nonce budget.
- teams should treat approval overrides as incident-only actions and persist a short reason with the approval record.
- the approval queue should sort expired requests ahead of soon-to-expire production requests, then fall back to oldest waiting requests.
- queue consumers should treat `requiresAttention` as an operator signal, not as an automatic approval trigger.
- override metadata belongs in the queue only as a boolean marker so dashboards can flag unusual requests without exposing the full reason everywhere.
- aging queue entries are often a release-coordination problem rather than an infrastructure problem; the queue should make that visible before workers start failing requests.
- a healthy queue view needs both elapsed waiting time and time-to-expiry because those values drive different operator decisions.
- once an approval expires, the deployment record should persist that transition in metadata so downstream tooling does not keep showing a misleading `pending` state.
- `markReady` should reject expired approvals with the same persisted metadata shape that an approval endpoint uses, otherwise API views and worker behavior drift apart.
- operators can work from either the queue-oriented endpoint or the per-deployment approval snapshot depending on whether they are triaging many requests or validating one request before approval.

## Approval endpoints

- `GET /deployments/approval-queue` lists pending approvals with urgency metadata.
- `GET /deployments/approval-overview` returns aggregate approval backlog counts for dashboards.
- `GET /deployments/:id/approval` returns the current approval state for a single deployment.
- `POST /deployments/:id/approve/:approvedBy` stores the approver and any incident-only override reason.
- see `docs/approval-operations.md` for the operator workflow and local validation drill.
- queue consumers should keep expired approvals separate from open pending approvals so backlog counts remain meaningful.
- approval snapshots are a better fit than raw deployment records when a dashboard only needs operator-facing approval state.
- approval overviews are a better fit than queue entries when the operator needs backlog size rather than individual request details.
- review the approval overview before paging engineering so approval debt is not mistaken for infrastructure failure.
- use the queue after the overview points to urgency, not as the first backlog measurement tool.
- combine the overview with the queue when production backlog and expiry risk both matter.
- approval overview filters should stay consistent across handoffs.
- approval backlog should be measured before escalating worker capacity.

## Recommended local overrides

```env
WORKER_CONCURRENCY=2
WORKER_RETRY_LIMIT=2
WORKER_RETRY_DELAY_MS=1500
WORKER_POLL_INTERVAL_MS=10000
STALE_VALIDATION_THRESHOLD_MS=45000
STALE_READY_THRESHOLD_MS=75000
STALE_BROADCAST_THRESHOLD_MS=150000
```

These values shorten the loop enough to make local failure drills practical without waiting
through production-sized thresholds. They are intentionally lower than the shared defaults
because a developer machine usually runs a single worker and a single local chain.

## Operator checklist

1. Confirm the environment policy matches the target network before approving a request.
2. Keep worker poll and retry settings below the stale thresholds for the same environment tier.
3. Record an approval override reason whenever production approval bypasses normal release timing.
4. Revisit thresholds after RPC provider changes because slower providers can look like stale workers.
5. Review the worker retry limit before raising concurrency so transient RPC failures do not fan out across every queued request.
6. Keep development defaults permissive enough for iteration, but never mirror production signer or mainnet allowances locally.
7. Validate the poll interval against observed deploy latency after every network upgrade or RPC provider swap.
8. Document any environment-specific threshold overrides in the release checklist so on-call engineers know which values are expected.
9. Treat worker retries as transport recovery only; repeated validation failures should push engineers toward request inspection instead of bigger retry loops.
10. Reconfirm approval window lengths whenever release coordination changes, especially if production approvals start to sit pending across shift changes.

## Local stack

1. Copy `.env.example` to `.env.local` and adjust any local RPC endpoints.
2. Run `npm run docker:up` to start PostgreSQL, Redis, and the local API container.
3. Install dependencies on the host if you want to run the service outside Docker.
4. Use `npm run docker:down` when you want to stop the local stack and preserve data volumes.

The compose setup is meant for integration work. It intentionally uses durable local volumes
so retry and lease behavior can be inspected across restarts.

## Planned modules

- request intake with environment and network validation
- deployment state machine with explicit transitions
- nonce allocation and release workflow
- gas policy engine with fallback estimation strategies
- rollback handlers for partially completed deployments
- administrative reporting and health endpoints

## Development principles

- keep transitions explicit and testable
- prefer idempotent writes around chain side effects
- capture enough context for incident review without leaking key material
- make operator workflows visible in logs and docs
- evolve feature slices in small reviewable steps
- normalize controller query parsing in one place when list-style endpoints share the same request shape

## Audit trail notes

- audit events should preserve release, environment, network, and workflow state for incident review
- signing identifiers and raw transaction material should be redacted before audit persistence
- constructor arguments should be summarized rather than copied verbatim when they add more noise than signal
- approval override reasons should be redacted in stored audit payloads even though they remain on the deployment record for direct operator review
- rollback plans should record which step ran without dumping the full internal context blob into every audit event

## Coordination notes

- Redis broadcast snapshots intentionally keep nonce lease ids and tx hashes as strings while parsing timing and counter fields into numbers.
- read models should rely on the parsed snapshot shape instead of re-parsing Redis payloads in controllers or dashboards.
- lock keys and status keys should always be released together so retries do not inherit stale heartbeat or phase data from the previous worker.
- heartbeat updates should touch both the expiring lock and the status snapshot because operators inspect the snapshot even after the lock rolls over.
- health responses should expose both the raw heartbeat lag and a higher-level lag bucket so dashboards can distinguish slightly delayed workers from clearly stalled broadcasts.
- lock renewals should also update the status snapshot so operators can see whether a worker is actively extending a claim versus merely leaving behind an old ready state.
- the first successful claim should seed renewal metadata so later health reads do not have to guess whether a zero renewal count means "never renewed" or "not tracked".

## Nonce lease notes

- the API now exposes recent nonce leases and per-deployment lease lookup so operators can confirm whether a retry is waiting on nonce state or on chain confirmation.
- lease summaries should present age and time-to-expiry in seconds because that is how operators reason about short-lived broadcast windows.
- historical released leases remain useful for debugging skipped nonces and should not be hidden from summary views.
- wallet-level reservation windows help operators tell whether a stalled request is blocked by active nonce capacity or by some unrelated worker issue.
- when active leases have a gap, the allocator should fill that gap before widening the reserved nonce range any further.
- duplicate reads from transient lease queries should not trick the allocator into inventing a false gap.

## Gas override notes

- manual overrides are bounded by network caps and floors, so the final gas price may differ from the requested value.
- deployment summaries should surface the final budget source and requested gas price so reviewers can understand why a request looks unusual.
- release operators should prefer a documented override over silent config changes when responding to a slow or congested network.
- when no override is provided, the request metadata should still persist null requested gas fields so downstream dashboards can distinguish omitted input from missing serialization.
- staging overrides are typically used for shared testnet congestion; production overrides should be rare and always correlate with an approval record.
- repeated production retries should dampen below the hard cap before every attempt converges on the same extreme gas price.

## Review checklist

1. Confirm the stored `gasBudgetSource` matches the request path you expected.
2. Compare the requested gas price with the network cap before assuming an operator typo.
3. Check whether the deployment summary shows a null requested gas price, which means the request used baseline policy rather than an override.
4. Check the failure classification metadata before manually retrying a failed deployment.
5. Use the retry review response to confirm whether retry is blocked by policy rather than by retry budget alone.

## Recovery candidate notes

- recovery candidates now include a severity value so dashboards can separate slightly stale requests from clearly abandoned work.
- a missing heartbeat is treated as critical because there is no evidence that a worker ever started the stage.
- warning candidates are useful for manual review before automatic recovery is triggered.
- critical candidates should normally pair with an operator action within the same review cycle, either forcing recovery or confirming that a worker is still progressing elsewhere.
- healthy candidates may still be interesting during incident review because they explain why recovery intentionally skipped a request.
- candidate severity should follow the freshest available signal, which may be a Redis phase timestamp even when the worker heartbeat is lagging.
- dashboards should surface whether recovery confidence came from a heartbeat or a snapshot so engineers can tell whether the worker or coordinator path is driving the decision.

## Operator workflow

1. Start with deployment summaries to identify the request, current status, and whether gas overrides or approvals made the request unusual.
2. Open the health snapshot to compare the stored deployment status with the latest Redis heartbeat and phase snapshot.
3. Check nonce lease lookup before retrying any request that appears ready or broadcasting, especially if a prior worker may still hold a lease.
4. Use recovery candidates to separate fresh requests from requests that have likely been abandoned by a worker.
5. Read the event timeline to confirm whether the request ever became ready, broadcasted, or started confirmation.
6. Open the raw audit list only after the timeline suggests a sensitive or unexpected transition that needs more detail.

## Timeline interpretation

- `deployment.ready` should usually indicate the request has a signed transaction hash and an active nonce lease.
- `deployment.broadcasted` should correlate with a Redis snapshot phase of `broadcasting` and a tx hash in metadata.
- `deployment.confirming` means chain submission happened and the service is waiting on block confirmations.
- `deployment.succeeded` should follow a confirming event with a confirmed block number in payload or metadata.
- repeated `deployment.failed` events often mean recovery and retry logic are competing with a slow or unstable network path.
- timeline events should surface severity and actor hints so operators can triage failed runs without opening every raw audit payload.
- approval-related timeline entries should carry the approver identity when it is available.
- succeeded events should also carry a small completion checkpoint so downstream readers can correlate the final phase, time, and signer without rehydrating the whole deployment row.

## Recovery playbook

1. If the candidate is `healthy`, leave it alone and review again only if the same deployment remains in the queue unexpectedly long.
2. If the candidate is `warning`, inspect the timeline before forcing recovery because the worker may simply be behind on writing a heartbeat.
3. If the candidate is `critical` and there is no nonce lease, the safest next step is usually a manual recovery or retry.
4. If the candidate is `critical` and a nonce lease is still active, confirm whether the worker is really dead before retrying and burning another nonce.
5. If the candidate is `critical` with a recent `broadcastedAt` snapshot, review chain state before assuming the request stalled entirely inside the service.

## Incident questions

- Did a production approval expire and then get replaced by an override?
- Did the request carry a manual gas override that was clipped to a cap or raised to a floor?
- Did the worker ever reserve a nonce for this request?
- Did a ready request fail before it emitted a broadcast event?
- Does the timeline show a clean transition sequence, or are there missing stages that suggest an interrupted worker?

## Review worksheet

1. Record the deployment id, release id, environment, and network.
2. Record whether the latest timeline event is `ready`, `broadcasted`, `confirming`, `failed`, or `succeeded`.
3. Record whether the health snapshot shows a heartbeat lag and whether that lag is above the recovery threshold.
4. Record whether a nonce lease is active, expired, or already released.
5. Record whether the request used a manual gas override and whether the final budget source matches the request notes.
6. Record whether the final action was wait, recover, retry, or escalate to engineering.
7. Record which screen or endpoint gave the decisive signal so the team can improve operator guidance later.
8. Record whether another deployment on the same wallet or network was active at the same time.
9. Record whether the request eventually succeeded after the first intervention or required another operator pass.
10. Record whether the timeline and recovery candidate severity changed after the intervention.
11. Record whether the final notes are clear enough for the next on-call engineer to follow.
12. Record whether the intervention changed any operator guidance that should be documented.
13. Record the final timestamp for the resolved state.
14. Record the failure category and suggested operator action shown in the summary, if present.
15. Record the digest fingerprint when signer comparison mattered across retries.

## Summary notes

- deployment summaries should keep healthy rows concise while still surfacing failure guidance when a run actually fails
- digest fingerprints are intended for operator comparison, not for cryptographic verification
- approval status should remain visible in summaries even when failure metadata is present
- summary rollups should include failures even when the list view hides them, otherwise the aggregate stops reflecting incident load
- rollups are intended for dashboards and review calls; the raw summary list is still the right tool when an operator needs deployment ids

## Summary rollup notes

- `GET /deployments/summary-rollup` reuses the summary filters and returns aggregate counts for status, approval backlog, and classified failures.
- the rollup endpoint is useful when incident response starts with "what kind of breakage do we have?" rather than "which exact request failed?"
- `awaitingApproval` is intentionally narrow and counts only `pending` requests whose approval metadata is still `pending`.
- `withRetryableFailures` helps separate failures that can move with another retry from failures that need an approval or request change.
- failure-category counts come from deployment metadata rather than from parsing failure reasons on the fly, so they remain stable across dashboards.
- operators should compare rollups before and after interventions to tell whether they improved the mix of active versus failed work.
- rollups are most trustworthy when operators reuse the same filter set between checks.

## Rollup workflow

1. Open `GET /deployments/summary-rollup?environment=production` at the start of incident triage.
2. Compare `failed` with `active` to decide whether the queue is stalled or merely busy.
3. Check `failureCategories` to decide which detailed endpoint to open next.
4. Use the regular summary list to find the exact deployment ids that match the rollup signal.
5. Re-run the same rollup after intervention to confirm the failure mix actually changed.

## Reporting workflow

- `docs/reporting-workflows.md` ties the reporting endpoints together into one operator workflow.
- start with aggregate endpoints before reading individual deployment summaries.
- compare approval, failure, nonce, and environment views before assuming the service has one global bottleneck.
- use signer and digest coverage endpoints when retry comparison or signer routing is part of the incident.
- prefer re-running the same filtered report after an intervention instead of switching filter sets mid-incident.
- keep the reporting filter set in handoff notes so later comparisons stay meaningful.

## Signing notes

- KMS signing aliases should distinguish environment and network tier so testnet activity cannot silently share mainnet key routing
- the signing digest should include release, network, gas budget, and constructor argument shape to make repeated requests easier to trace
- services should persist only the signer alias and transaction hash, not the raw signed payload
