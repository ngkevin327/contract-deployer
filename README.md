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

## Example local environment

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=deployments
WORKER_CONCURRENCY=4
MAX_DEPLOYMENT_ATTEMPTS=4
RETRY_BASE_DELAY_MS=15000
ROLLBACK_TIMEOUT_MS=120000
RINKEBY_RPC_URL=http://localhost:8545
KOVAN_RPC_URL=http://localhost:8546
MAINNET_CONFIRMATIONS=8
MAINNET_GAS_CAP_GWEI=120
```

These values are enough to start the API locally without wiring real signing material.
The service still needs environment-specific approval and signing providers before it can
progress a request past the preflight stages in higher environments.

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

## Signing notes

- KMS signing aliases should distinguish environment and network tier so testnet activity cannot silently share mainnet key routing
- the signing digest should include release, network, gas budget, and constructor argument shape to make repeated requests easier to trace
- services should persist only the signer alias and transaction hash, not the raw signed payload
