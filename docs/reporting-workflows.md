# Reporting Workflows

This guide ties together the deployment reporting endpoints that operators now use during
incident review, release handoff, and day-to-day queue inspection.

## Main reporting endpoints

- `GET /deployments/summaries`
- `GET /deployments/summary-rollup`
- `GET /deployments/failure-rollup`
- `GET /deployments/approval-overview`
- `GET /deployments/nonce-pressure`
- `GET /deployments/signer-summary`
- `GET /deployments/digest-coverage`
- `GET /deployments/release-activity`
- `GET /deployments/environment-activity`

## Questions each endpoint answers

- `summaries`: which individual deployments look unusual right now?
- `summary-rollup`: how much active versus failed work exists in the current filter set?
- `failure-rollup`: which failure families and operator actions dominate the incident?
- `approval-overview`: is the backlog blocked on release approvals rather than infrastructure?
- `nonce-pressure`: are reserved nonces piling up on a specific network?
- `signer-summary`: which signer aliases are actually in play for the filtered set?
- `digest-coverage`: are signer fingerprints present where operators expect them?
- `release-activity`: is one release train failing across multiple deployments or networks?
- `environment-activity`: is the problem isolated to staging, production, or both?

## Suggested reporting sequence

1. Start with `summary-rollup` for the affected environment.
2. Check `failure-rollup` if the failed count is non-trivial.
3. Check `approval-overview` before assuming worker or RPC saturation.
4. Check `nonce-pressure` if active work is high but progress looks flat.
5. Check `release-activity` when several contracts appear tied to the same release train.
6. Check `environment-activity` to see whether staging noise is masking a production issue.
7. Open `summaries` only after the aggregate views point to the specific slice worth reading.

## Example drill for a production release slowdown

1. Call `GET /deployments/summary-rollup?environment=production`.
2. If `failed` is elevated, call `GET /deployments/failure-rollup?environment=production`.
3. If `awaitingApproval` or `approvedWithOverride` looks relevant, call `GET /deployments/approval-overview?environment=production`.
4. If active work is high but failures are low, call `GET /deployments/nonce-pressure?environment=production`.
5. If multiple contracts share the incident, call `GET /deployments/release-activity?environment=production`.
6. Compare the same views for staging only if production alone does not explain the issue.

## Common interpretations

- high `failed` with low `awaitingApproval` usually points at transport, signer, or request quality issues.
- high `awaitingApproval` with low `failed` usually means the bottleneck is human coordination.
- high `nonce-pressure.activeReservations` with low `failure-rollup.totalFailures` can mean healthy but congested throughput.
- high `digest-coverage.withoutDigestFingerprint` means operators may struggle to compare retries safely.
- one release dominating `release-activity` often means the release train itself needs attention, not just one deployment.
- one environment dominating `environment-activity` means dashboards should stop treating the issue as global.

## Filters worth reusing

- `environment=production`
- `environment=staging`
- `approvalStatus=pending`
- `approvedWithOverride=true`
- `failureCategory=rpc`
- `failureOperatorAction=inspect-rpc`
- `signerKeyId=alias/deployments-production-mainnet`
- `releaseId=<release id>`

## Handoff guidance

- record the exact filters used for every reporting snapshot shared across shifts.
- share both one aggregate response and one list response so the next engineer has scale and detail.
- note whether the decisive signal came from approval, nonce, failure, signer, release, or environment reporting.
- if the team used an override approval, mention whether it changed the aggregate backlog afterward.
- if the issue was isolated to staging, say so explicitly to avoid unnecessary production escalation.

## What this reporting set should prevent

- treating approval debt like infrastructure failure
- treating staging noise like a production incident
- treating one release train as many unrelated deployment failures
- treating signer visibility gaps as chain instability
- treating nonce congestion as a retry-policy problem

## Review checklist

- did the operator start with an aggregate view before opening individual deployments?
- did the final notes mention the filter set that drove the conclusion?
- did the response path distinguish approval backlog from worker congestion?
- did the team identify whether the problem followed a release, a network, an environment, or a signer?
- did the team re-run the same aggregate after intervention to confirm the situation changed?
