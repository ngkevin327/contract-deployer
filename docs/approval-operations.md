# Approval Operations

This document covers the manual approval path for staging and production deployments.
The API now exposes both a queue-oriented view and a per-deployment approval snapshot so
operators can decide whether to approve, wait, or re-request a deployment without reading
the full database row.

## Surfaces

- `GET /deployments/approval-queue` returns pending approval entries sorted by urgency.
- `GET /deployments/:id/approval` returns the approval state for a single deployment.
- `POST /deployments/:id/approve/:approvedBy` records the approver and optional override reason.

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
