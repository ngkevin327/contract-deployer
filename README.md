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

## Approval policy guide

- `development` requests do not require manual approval and should never route to mainnet.
- `staging` keeps approvals open longer because smoke deploys are commonly queued behind shared testnet dependencies.
- `production` approvals expire faster and disallow concurrent deployment windows so a single release train owns the nonce budget.
- teams should treat approval overrides as incident-only actions and persist a short reason with the approval record.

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

## Nonce lease notes

- the API now exposes recent nonce leases and per-deployment lease lookup so operators can confirm whether a retry is waiting on nonce state or on chain confirmation.
- lease summaries should present age and time-to-expiry in seconds because that is how operators reason about short-lived broadcast windows.
- historical released leases remain useful for debugging skipped nonces and should not be hidden from summary views.

## Gas override notes

- manual overrides are bounded by network caps and floors, so the final gas price may differ from the requested value.
- deployment summaries should surface the final budget source and requested gas price so reviewers can understand why a request looks unusual.
- release operators should prefer a documented override over silent config changes when responding to a slow or congested network.
- when no override is provided, the request metadata should still persist null requested gas fields so downstream dashboards can distinguish omitted input from missing serialization.
- staging overrides are typically used for shared testnet congestion; production overrides should be rare and always correlate with an approval record.

## Review checklist

1. Confirm the stored `gasBudgetSource` matches the request path you expected.
2. Compare the requested gas price with the network cap before assuming an operator typo.
3. Check whether the deployment summary shows a null requested gas price, which means the request used baseline policy rather than an override.

## Recovery candidate notes

- recovery candidates now include a severity value so dashboards can separate slightly stale requests from clearly abandoned work.
- a missing heartbeat is treated as critical because there is no evidence that a worker ever started the stage.
- warning candidates are useful for manual review before automatic recovery is triggered.
- critical candidates should normally pair with an operator action within the same review cycle, either forcing recovery or confirming that a worker is still progressing elsewhere.
- healthy candidates may still be interesting during incident review because they explain why recovery intentionally skipped a request.

## Signing notes

- KMS signing aliases should distinguish environment and network tier so testnet activity cannot silently share mainnet key routing
- the signing digest should include release, network, gas budget, and constructor argument shape to make repeated requests easier to trace
- services should persist only the signer alias and transaction hash, not the raw signed payload
