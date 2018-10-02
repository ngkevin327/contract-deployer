# Summary Operations

Deployment summaries are the fast path for operators who need to decide what to do next
without opening the full deployment record, raw audit payloads, or Redis state first.

## Summary fields to watch

- `approvalStatus` shows whether approval state is likely to matter for the next action.
- `failureCategory` shows the main class of failure when the request has already failed.
- `failureOperatorAction` gives the first operator action the service expects.
- `digestFingerprint` gives a short signer-input fingerprint for retry comparison.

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
