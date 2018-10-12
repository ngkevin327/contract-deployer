# Approval Operations

This document covers the manual approval path for staging and production deployments.
The API now exposes both a queue-oriented view and a per-deployment approval snapshot so
operators can decide whether to approve, wait, or re-request a deployment without reading
the full database row.

## Surfaces

- `GET /deployments/approval-queue` returns pending approval entries sorted by urgency.
- `GET /deployments/approval-overview` returns aggregate approval backlog counts for dashboards and incident calls.
- `GET /deployments/:id/approval` returns the approval state for a single deployment.
- `POST /deployments/:id/approve/:approvedBy` records the approver and optional override reason.

## Overview fields

- `totalManualApprovals` counts requests that actually require or required approval at some point.
- `pendingApprovals` counts only requests that are still pending and still blocked on approval.
- `expiredApprovals` counts requests whose approval window already closed.
- `approvedWithOverride` counts requests approved under incident or exception handling.
- `productionPending` isolates the production slice of the pending backlog.
- `byEnvironment` gives one compact record per environment with total, pending, and expired counts.

## Overview use cases

- start with the overview when the first question is "how much approval work is in flight?" rather than "which single request should I open first?"
- compare `pendingApprovals` with `expiredApprovals` to tell whether the team is behind or simply busy.
- compare `productionPending` against `byEnvironment.staging.pending` before escalating a release delay.
- use the queue only after the overview suggests there is enough urgency to inspect individual items.
- use the per-deployment snapshot after the queue identified the exact request you want to approve or re-request.

## Overview reading guide

- a rising `pendingApprovals` count without a matching rise in `expiredApprovals` usually points to release coordination lag rather than a broken worker path.
- a rising `expiredApprovals` count means the team is missing approval windows, which is materially different from a healthy but busy queue.
- `approvedWithOverride` should stay low; if it climbs, review whether the release process is leaning on incident exceptions too often.
- `productionPending` is the fastest signal that a release train may be blocked on people rather than on infrastructure.
- `byEnvironment` is useful for showing that staging noise should not automatically be treated like production risk.

## Suggested queries

- `GET /deployments/approval-overview?environment=production`
- `GET /deployments/approval-overview?approvalStatus=pending`
- `GET /deployments/approval-overview?environment=staging&approvalStatus=expired`
- `GET /deployments/approval-overview?requestedBy=platform-release`

## Triage patterns

1. Use the overview first during handoff between release managers.
2. If `productionPending` is non-zero, pivot into the queue immediately.
3. If `expiredApprovals` is non-zero, check whether those requests still appear in deployment summaries as failures.
4. If `approvedWithOverride` increased, capture the incident context before the next shift change.
5. Re-run the same overview after approvals are granted to confirm the backlog actually moved.

## Shift handoff notes

- include the latest overview payload in handoff notes when approvals are the bottleneck.
- call out whether the backlog is mostly staging or production so the next operator knows how aggressively to respond.
- if overrides were used, note whether they were incident-driven or simply release-schedule driven.
- record whether any expired approvals were deliberately left to be re-requested later.

## Questions to ask before approving from the backlog

- Is the request still the intended release for that environment?
- Has the approval window already shortened enough that the worker may miss it again?
- Does the summary or failure rollup suggest this request is part of a larger infrastructure issue?
- Is the request production-critical, or is staging backlog creating noise around a smaller incident?
- Did a previous shift already approve a similar request with an override?

## Review shortcuts

- overview first for scale
- queue second for urgency
- snapshot third for a single request decision
- summary if the request already failed
- timeline if the request state looks inconsistent
- health if the worker may already be acting
- queue ordering should still decide which individual request to inspect first
- overview filters should be recorded in handoff notes
- backlog shifts should be compared against the same filter set

## Queue fields

- `waitingMinutes` shows how long the request has been waiting since approval was requested.
- `expiresInMinutes` shows how much time remains before the window closes.
- `priority` is `normal`, `high`, or `critical`.
- `approvalAgeBand` is `fresh`, `aging`, or `stale`.
- `requiresAttention` is a UI hint for dashboards and on-call views.
- `overrideReasonRecorded` indicates that the deployment has an incident-style override attached.

## Queue ordering

1. Expired requests should appear first.
2. Production requests that are close to expiry should appear before ordinary staging requests.
3. Older waiting requests should sort ahead of newer requests when priority is otherwise equal.

The queue is meant to highlight coordination risk, not to trigger automatic approval.

## Snapshot fields

- `approvalRequired` distinguishes production and staging requests from development traffic.
- `approvalStatus` can be `not-required`, `pending`, `approved`, `expired`, or `unknown`.
- `canPrepare` shows whether the worker should be allowed to continue toward signing and nonce reservation.
- `approvedWithOverride` is a boolean indicator only; the raw override reason remains on the deployment record.

## Expected operator flow

1. Open the approval queue and identify items marked `critical` or `high`.
2. Open the single-deployment snapshot before approving to confirm the request is still in window.
3. Record an override reason only when normal release timing has already been bypassed.
4. Re-check the snapshot after approval if the worker is already polling the same request.

## Common decisions

- Approve immediately when the queue entry is expected, the release train is active, and the snapshot still shows an open window.
- Wait when the request is fresh, staging-only, and the queue shows no attention flags.
- Re-request the deployment when the snapshot shows `expired` and the release still needs to proceed.
- Escalate when a production request is both close to expiry and missing the expected release context.

## Expiry behavior

- Once the approval window closes, the service persists `approvalStatus: expired`.
- Expired requests should not continue to show `pending` in dashboards or API consumers.
- Workers should defer still-pending approvals, but expired approvals should fall into the failure path so the queue does not silently stall.

## Example queue interpretation

- `priority: normal` plus `approvalAgeBand: fresh` usually means a newly created staging request.
- `priority: high` plus `expiresInMinutes` under ten usually means production needs a quick operator pass.
- `priority: critical` plus `approvalStatus: expired` means the request missed its approval window and should not be revived silently.
- `overrideReasonRecorded: true` should prompt a quick check that the release notes still justify the override.

## Dashboard notes

- Queue widgets should sort by the API ordering instead of re-sorting locally.
- Snapshots should be safe to refresh frequently because they are derived from persisted deployment state.
- UI surfaces should show the override marker without displaying the full override reason everywhere.
- Approval counts should separate expired requests from open pending requests to avoid false backlog inflation.

## Example responses

```json
{
  "totalManualApprovals": 5,
  "pendingApprovals": 2,
  "expiredApprovals": 1,
  "approvedWithOverride": 1,
  "productionPending": 1,
  "byEnvironment": [
    {
      "environment": "production",
      "total": 3,
      "pending": 1,
      "expired": 1
    },
    {
      "environment": "staging",
      "total": 2,
      "pending": 1,
      "expired": 0
    }
  ]
}
```

```json
{
  "deploymentId": "dep-42",
  "approvalStatus": "pending",
  "priority": "high",
  "waitingMinutes": 18,
  "expiresInMinutes": 7,
  "requiresAttention": true
}
```

```json
{
  "deploymentId": "dep-42",
  "approvalRequired": true,
  "approvalStatus": "approved",
  "approvedBy": "release-manager",
  "approvedWithOverride": false,
  "canPrepare": true
}
```

```json
{
  "id": "dep-42",
  "approvalStatus": "approved",
  "failureCategory": "approval",
  "failureOperatorAction": "review-approval"
}
```

## Local validation drill

1. Create a staging deployment and leave it pending approval.
2. Confirm the queue entry shows `priority: normal` or `high` depending on its age.
3. Wait until the remaining approval window is nearly exhausted.
4. Confirm the queue upgrades the request priority before expiry.
5. Wait past the approval window and confirm both the queue and snapshot report `expired`.

## Review checklist

- Did the queue sort expired approvals ahead of open approvals?
- Did the snapshot report `canPrepare: false` for pending and expired requests?
- Did the approval endpoint preserve the approver and override markers for approved requests?
- Did expired requests stop showing a misleading `pending` state in later reads?
- Did the worker continue deferring open approvals without marking them failed?
- Did the production queue entries become more urgent as expiry approached?
- Did the deployment summary preserve approval status even when it also showed failure guidance?

## Cross-checks

- If a summary shows `failureCategory: approval`, confirm the approval snapshot or queue explains why.
- If a summary shows a digest fingerprint, confirm the approval record still matches the release you expect.
- If a request is approved but failed, verify that operators are not conflating approval state with retry eligibility.
- If the overview shows a growing expired count, confirm operators are not relying only on the queue and missing stalled approvals in older requests.
