# Summary Operations

Deployment summaries are the fast path for operators who need to decide what to do next
without opening the full deployment record, raw audit payloads, or Redis state first.

## Summary fields to watch

- `approvalStatus` shows whether approval state is likely to matter for the next action.
- `failureCategory` shows the main class of failure when the request has already failed.
- `failureOperatorAction` gives the first operator action the service expects.
- `digestFingerprint` gives a short signer-input fingerprint for retry comparison.

## Rollup endpoint

- `GET /deployments/summary-rollup` returns a compact aggregate across the same filtered request set used by the summary list.
- rollups always include failed deployments, even if the caller passed `includeFailures=false`, because the failed count becomes misleading otherwise.
- the endpoint accepts the same `environment`, `approvalStatus`, and `failureCategory` filters as the list endpoints.
- `statuses` is meant for dashboard cards or compact tables rather than for replacing the underlying request list.
- `failureCategories` is useful when on-call engineers are trying to tell whether an incident is concentrated in RPC, approval, or nonce handling.

## Rollup fields

- `total` counts every request returned by the rollup filter set.
- `active` counts requests still occupying operator attention or worker time.
- `failed` counts requests that have already fallen into the failure path.
- `awaitingApproval` counts pending requests whose approval state is still `pending`.
- `withRetryableFailures` counts failed requests that policy still allows to retry.
- `statuses` breaks the total into deployment lifecycle states.
- `failureCategories` counts only requests that actually carry a classified failure category.

## Example rollup

```json
{
  "total": 7,
  "active": 4,
  "failed": 2,
  "awaitingApproval": 1,
  "withRetryableFailures": 1,
  "statuses": [
    {
      "status": "broadcasting",
      "count": 1
    },
    {
      "status": "failed",
      "count": 2
    },
    {
      "status": "pending",
      "count": 2
    },
    {
      "status": "ready",
      "count": 2
    }
  ],
  "failureCategories": [
    {
      "category": "approval",
      "count": 1
    },
    {
      "category": "rpc",
      "count": 1
    }
  ]
}
```

## Rollup reading tips

- a high `active` count with a low `failed` count usually means the system is busy, not necessarily unhealthy.
- a large gap between `failed` and `withRetryableFailures` means policy or approval constraints, not retry budget, are blocking recovery.
- `awaitingApproval` is a release-coordination indicator, not a worker-capacity indicator.
- use `failureCategories` to decide whether to open health, approval, or nonce endpoints next.
- compare rollups between `staging` and `production` before assuming a chain-wide issue.

## Rollup drill

1. Pull the rollup for the affected environment.
2. Compare `failed` against `withRetryableFailures`.
3. If `awaitingApproval` is elevated, open the approval queue before paging engineering.
4. If `failureCategories.rpc` dominates, compare health snapshots before increasing retry pressure.
5. If `failureCategories.approval` dominates, review release timing and approval expiry before requeueing work.

## Rollup review notes

- capture the exact filter set used for the rollup so later responders can reproduce the same view.
- if the rollup changed only because the filter changed, treat that as an investigation artifact rather than as real recovery progress.
- compare the rollup against the deployment summary list whenever counts feel surprising; the list is still the source of truth for individual requests.

## Typical interpretations

- `failureCategory: rpc` plus `failureOperatorAction: inspect-rpc` usually means chain or provider turbulence, not a malformed request.
- `failureCategory: approval` usually means the next stop is the approval workflow, not an immediate retry.
- `failureCategory: null` on a healthy row is expected and should not be treated as missing data.
- a stable `digestFingerprint` across retries suggests signing inputs stayed the same even if execution failed later.

## When summaries are enough

- You only need to decide whether the next action is retry, approval review, or infrastructure inspection.
- The deployment already has a clear failed or ready state.
- The operator is comparing several requests and needs a compact table view.

## When summaries are not enough

- The summary points at approval problems but the release still looks time-sensitive.
- The fingerprint changed across retries and the operator needs to know why.
- The request is broadcasting or confirming and health data may contradict the summary.
- The same wallet appears saturated and nonce state may be the real bottleneck.

## Operator sequence

1. Read the summary row.
2. If `failureCategory` is present, follow `failureOperatorAction` first.
3. If the action points to approval, open the approval snapshot or approval queue.
4. If the action points to infrastructure, open timeline and health before retrying.
5. If the digest fingerprint changed, compare the request inputs before assuming the same retry conditions.

## Example rows

```json
{
  "id": "dep-401",
  "status": "failed",
  "approvalStatus": "approved",
  "failureCategory": "rpc",
  "failureOperatorAction": "inspect-rpc",
  "digestFingerprint": "abc123def456"
}
```

```json
{
  "id": "dep-402",
  "status": "ready",
  "approvalStatus": "approved",
  "failureCategory": null,
  "failureOperatorAction": null,
  "digestFingerprint": "abc123def456"
}
```

## Review prompts

- Did the summary point to the same next action the on-call engineer would have chosen manually?
- Did approval status remain visible even after the request failed?
- Was the digest fingerprint enough to compare retries without leaking raw signer data?
