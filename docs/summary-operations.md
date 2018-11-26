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

## Approval expiry endpoint

- `GET /deployments/approval-expiry` summarizes how much pending work is at risk of falling out of its approval window.
- the endpoint uses the same list filters as the main deployment list and always includes failed rows so approval drift is not hidden after a late transition.
- `pendingApprovals` counts requests still in `pending` with `approvalStatus=pending`.
- `expiredApprovals` counts either explicit `approvalStatus=expired` metadata or requests whose `approvalExpiresAt` is already behind the summary clock.
- `expiringWithinThirtyMinutes` is the handoff indicator for release managers; it should trigger coordination before an engineer retries or re-prepares anything.
- `approvedAfterExpiry` highlights exceptions where an approval arrived after the nominal expiry window and deserves a follow-up on policy or tooling.
- `missingExpiryWindows` is a configuration quality signal; it should stay at zero for environments that require approvals.

## Approval expiry drill

1. Pull `GET /deployments/approval-expiry?environment=production` before the release handoff window.
2. If `expiringWithinThirtyMinutes` is elevated, compare the result against `/deployments/approval-queue` to find the oldest blockers.
3. If `expiredApprovals` jumps while the queue is flat, inspect approval policy defaults before retrying requests.
4. If `approvedAfterExpiry` is non-zero, review whether operators are bypassing the intended approval window.
5. Treat `missingExpiryWindows` as a policy bug, not as an operator-actionable incident.

## Example approval expiry response

```json
{
  "totalTrackedDeployments": 4,
  "pendingApprovals": 2,
  "expiredApprovals": 1,
  "expiringWithinThirtyMinutes": 1,
  "approvedAfterExpiry": 1,
  "missingExpiryWindows": 0,
  "byEnvironment": [
    {
      "environment": "production",
      "pendingApprovals": 2,
      "expiredApprovals": 1,
      "expiringSoon": 1,
      "approvedAfterExpiry": 1
    }
  ],
  "windows": [
    {
      "window": "expired",
      "deploymentCount": 1,
      "statuses": ["pending"]
    },
    {
      "window": "expiring-soon",
      "deploymentCount": 1,
      "statuses": ["pending"]
    }
  ]
}
```

## Approval expiry interpretation

- rising `pendingApprovals` with flat `approval-queue` data usually means teams are creating work faster than approvers are clearing it.
- `approvedAfterExpiry` should remain rare; frequent late approvals suggest operators are relying on tribal knowledge instead of system policy.
- if `expiredApprovals` clusters in one environment, verify that environment policy has a realistic approval window before blaming release coordination.
- `missing-expiry` windows are a data-quality problem and should be corrected before the next high-risk release.

## Rollback debt endpoint

- `GET /deployments/rollback-debt` focuses on failed requests that may still require operator-driven cleanup.
- use this endpoint when the incident question is "what cleanup debt did failure leave behind?" rather than "why did the request fail?"
- `deploymentsNeedingRollback` tracks failed rows whose metadata says required rollback steps still exist.
- `missingRollbackPlans` highlights failures where cleanup is probably needed but the structured plan was never persisted.
- `blockingRollbackSteps` is the rough workload indicator for manual or scripted rollback activity across the filtered set.

## Rollback debt reading tips

- high `missingRollbackPlans` with low `deploymentsNeedingRollback` usually means persistence gaps, not necessarily a dangerous live state.
- a cluster of `action-required` buckets in production should trigger rollback review before broad retries.
- if `covered` dominates but incidents remain open, the rollback plan may exist while the underlying execution is still blocked.
- compare rollback debt with `failure-rollup` when responders need to separate root cause from cleanup scope.

## Example rollback debt response

```json
{
  "failedDeployments": 3,
  "deploymentsNeedingRollback": 2,
  "missingRollbackPlans": 1,
  "blockingRollbackSteps": 3,
  "byEnvironment": [
    {
      "environment": "production",
      "failedDeployments": 2,
      "deploymentsNeedingRollback": 2,
      "missingRollbackPlans": 1,
      "blockingRollbackSteps": 3
    }
  ],
  "buckets": [
    {
      "bucket": "action-required",
      "deploymentCount": 1,
      "statuses": ["failed"]
    },
    {
      "bucket": "missing-plan",
      "deploymentCount": 1,
      "statuses": ["failed"]
    }
  ]
}
```

## Rollback debt drill

1. Pull the filtered rollback debt summary for the environment and release you plan to recover.
2. Open the failed request list only for `action-required` and `missing-plan` rows.
3. If `missingRollbackPlans` is non-zero, inspect audit and timeline data before recreating manual cleanup steps.
4. If `blockingRollbackSteps` is high, split cleanup ownership before retrying deployments from the same release.
5. Re-check `rollback-debt` after cleanup; the value should fall before the failure rollup fully clears.

## Retry exhaustion endpoint

- `GET /deployments/retry-exhaustion` shows which failed requests are still recoverable and which ones have burned through the retry budget.
- the service evaluates the summary against the configured runtime max-attempt value, so environment settings change the exhausted threshold automatically.
- `retryableFailures` counts failures that policy still permits to retry.
- `exhaustedFailures` counts failures that are both retryable in principle and already at or above the configured attempt budget.
- `averageAttemptCount` is a rough indicator for whether the failure set is young or already thrashed.

## Retry exhaustion interpretation

- `policy-blocked` buckets mean another retry is not the next action, even if the attempt count is low.
- a high `averageAttemptCount` with low `exhaustedFailures` often means the system is retrying around the threshold but not fully giving up yet.
- rising `exhaustedFailures` in one failure category usually points at a deeper infrastructure or policy mismatch, not simple bad luck.
- compare retry exhaustion with `failure-rollup` before increasing worker concurrency.

## Example retry exhaustion response

```json
{
  "failedDeployments": 3,
  "retryableFailures": 2,
  "exhaustedFailures": 1,
  "averageAttemptCount": 2.3,
  "byFailureCategory": [
    {
      "category": "approval",
      "deploymentCount": 1,
      "exhaustedFailures": 0
    },
    {
      "category": "rpc",
      "deploymentCount": 2,
      "exhaustedFailures": 1
    }
  ],
  "buckets": [
    {
      "bucket": "exhausted",
      "deploymentCount": 1,
      "statuses": ["failed"]
    },
    {
      "bucket": "recoverable",
      "deploymentCount": 1,
      "statuses": ["failed"]
    }
  ]
}
```

## Retry exhaustion drill

1. Pull the retry exhaustion summary for the affected environment.
2. Compare `exhaustedFailures` against `retryableFailures` before approving any bulk retry.
3. If one failure category dominates, open its supporting endpoint or logs before touching queue settings.
4. If `policy-blocked` rows dominate, stop retry tuning and review approval or release policy instead.
5. Re-check the summary after intervention to confirm the failed set actually moved.

## Release collision endpoint

- `GET /deployments/release-collisions` highlights duplicate release IDs and overlapping contract targets across the filtered request set.
- use it when operators suspect a release was queued twice, or when multiple requests appear to be racing toward the same target contract.
- `duplicateReleaseIds` counts release identifiers reused across more than one request.
- `duplicateContractTargets` counts contract/environment/network targets that have more than one request pointed at them.
- `affectedDeployments` is the broadest blast-radius indicator for duplicate work.

## Release collision reading tips

- duplicated release IDs across different environments may be intentional; duplicated contract targets in the same environment deserve more scrutiny.
- if `affectedDeployments` is high but `duplicateReleaseIds` is low, the real issue is likely parallel work against one contract target.
- compare release collisions with queue saturation before deciding whether to cancel, serialize, or let the queue drain naturally.
- use the per-target breakdown to identify which release IDs need sequencing rather than immediate deletion.

## Example release collision response

```json
{
  "duplicateReleaseIds": 1,
  "duplicateContractTargets": 1,
  "affectedDeployments": 3,
  "byReleaseId": [
    {
      "releaseId": "rel-1",
      "deploymentCount": 2,
      "environments": ["production"]
    }
  ],
  "byContractTarget": [
    {
      "contractTarget": "Treasury:production:mainnet",
      "deploymentCount": 3,
      "releaseIds": ["rel-1", "rel-2"]
    }
  ]
}
```

## Release collision drill

1. Pull the collision summary for the affected environment and contract name.
2. Check `byContractTarget` before cancelling anything, because same-target overlap is higher risk than reused labels alone.
3. Compare the affected targets against queue saturation to see whether the system is already absorbing the overlap.
4. If one release ID appears multiple times, review audit and request metadata to decide whether the duplicate is intentional.
5. Document the chosen resolution so future responders understand whether serialization or cancellation was expected.

## Signer drift endpoint

- `GET /deployments/signer-drift` summarizes whether signer keys, digest fingerprints, and signing metadata are drifting across a filtered deployment set.
- use it when retries look correct on paper but the signing path may have changed underneath them.
- `digestMismatches` counts signer keys that saw more than one digest fingerprint within the result set.
- `missingSigningIntent` and `missingAlgorithm` are metadata quality checks that help explain why signer comparisons are incomplete.
- `bySigner` is the fastest way to spot one key behaving differently from the rest.

## Signer drift reading tips

- a signer with several digests is not always wrong, but it deserves a closer look if the release ID and constructor inputs should have stayed stable.
- `missingAlgorithm` often points at older rows or partial instrumentation rather than a cryptographic issue by itself.
- compare signer drift with retry exhaustion when responders suspect retries are mutating inputs between attempts.
- if one environment shows healthy signer metadata and another does not, check rollout order before assuming a KMS fault.

## Example signer drift response

```json
{
  "totalSignedDeployments": 3,
  "signerKeyCount": 2,
  "digestMismatches": 1,
  "missingSigningIntent": 1,
  "missingAlgorithm": 1,
  "bySigner": [
    {
      "signerKeyId": "kms-prod",
      "deploymentCount": 2,
      "digestCount": 2,
      "missingSigningIntent": 0,
      "algorithms": ["ECDSA_SHA_256"]
    }
  ],
  "byAlgorithm": [
    {
      "algorithm": "ECDSA_SHA_256",
      "deploymentCount": 2,
      "signerKeys": ["kms-prod"]
    }
  ]
}
```

## Signer drift drill

1. Pull the signer drift summary for the affected release or contract.
2. Check whether the drift sits on one signer key or spans multiple keys.
3. Compare digest differences against retry history before assuming KMS inconsistency.
4. If metadata is missing, confirm whether the gap is historical or from current traffic.
5. Capture the result in the incident notes so later retries can be compared against the same baseline.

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
