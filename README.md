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
