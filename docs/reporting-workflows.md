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
# Reporting Workflows

## Approval window triage

- Start with `GET /deployments/approval-expiry` when release coordinators report that pending work is aging out.
- Filter by `environment` first so staging churn does not hide production risk.
- Use `windows` to separate actively expiring work from historical late approvals.
- If `missingExpiryWindows` is non-zero, fix the environment policy before reviewing individual requests.

## Suggested operator sequence

1. Pull the approval expiry summary for the affected environment.
2. Compare `pendingApprovals` against `approval-queue` to confirm whether the bottleneck is approval capacity or request volume.
3. Sort affected deployment IDs by `approvalRequestedAt` in the full request list before chasing retries.
4. If `approvedAfterExpiry` appears, capture those requests for post-incident review instead of silently reusing the exception.
5. After approvals clear, verify the same request set in `summary-rollup` to confirm the queue actually drained.

## Coordination notes

- Approval expiry data is meant for release managers and on-call engineers, not for end-user reporting.
- Treat the summary as a decision aid for coordination; the underlying deployment list remains the source of truth for exact timestamps.
- When incident updates mention "approvals are backing up," include both the environment and the `expiringWithinThirtyMinutes` count so responders know how urgent the queue is.

## Rollback debt triage

- Start with `GET /deployments/rollback-debt?environment=production` after a noisy failure burst or aborted release.
- Review `missingRollbackPlans` before asking operators to re-run rollback steps manually.
- Use `blockingRollbackSteps` as the rough estimate for how much cleanup work remains in the batch.
- If `action-required` buckets rise while the failure rate is stable, the team is paying down root cause slower than cleanup debt accumulates.

## Suggested rollback handoff notes

- Include the filtered environment, release ID, and `blockingRollbackSteps` count in the handoff so the next responder knows the cleanup scope immediately.
- When `missingRollbackPlans` is non-zero, record whether the team recreated the plan from audit history or intentionally deferred cleanup.
- Treat repeated `action-required` rows for the same release as a sequencing problem, not just a deployment-service defect.
- If rollback debt stays high while confirmation traffic looks normal, focus on cleanup tooling instead of chain health.

## Escalation prompts

- "Rollback debt is rising" should always be followed by the environment and the count of `missingRollbackPlans`.
- "Cleanup is blocked" should mention whether the blocker is missing plan data or outstanding required steps.
- "Safe to retry" should only be used once the rollback debt view shows either `covered` or no remaining failed rows for the release.
- If the handoff skips rollback debt entirely, ask for it before approving a bulk retry.

## Review questions

- Did the rollback debt view narrow the cleanup scope before anyone retried failed deployments?
- Did the handoff capture whether missing rollback plans were recreated or deferred?

## Retry budget triage

- Start with `GET /deployments/retry-exhaustion` when responders are debating whether to keep retrying or escalate.
- Filter by environment and failure category before discussing bulk requeues.
- Use `exhaustedFailures` as the indicator that automation already spent its normal budget.
- If `policy-blocked` dominates, route the incident to approval, release, or policy owners instead of raising retry pressure.
- If `recoverable` dominates with low attempt counts, compare worker and chain health before changing configuration.

## Retry handoff notes

- Include both `averageAttemptCount` and `exhaustedFailures` when explaining why a release was or was not requeued.
- If the same failure category is exhausted across environments, call that out explicitly in the handoff.
- When a responder overrides the normal retry budget, capture that decision outside the summary so the next on-call engineer understands why history diverged from policy.

## Retry review prompts

- Did the summary show whether the incident was truly out of retry budget or only policy-blocked?
- Did the handoff identify the dominant failure category before asking for more retries?
- Did responders compare retry exhaustion with worker health before changing automation settings?

## Release duplication triage

- Start with `GET /deployments/release-collisions` when a release appears twice in the queue or on the same contract target.
- Filter by environment before assuming the duplication is dangerous.
- Review `byContractTarget` first when the risk is on-chain contention, and `byReleaseId` first when the risk is process duplication.
- If the same target is duplicated while queue saturation is already high, serialize work before adding more retries or workers.

## Release duplication handoff notes

- Include the exact contract target string in the handoff when duplicates share the same chain destination.
- Note whether the duplicate release IDs are active simultaneously or one is already failed/succeeded.
- If responders decide duplicates are intentional, record that explicitly so later operators do not "clean up" legitimate parallel work.

## Release duplication review prompts

- Did the collision summary distinguish between harmless cross-environment reuse and dangerous same-target overlap?
- Did the handoff capture whether duplicate requests were serialized, cancelled, or intentionally left alone?
- Did responders compare contract-target collisions against queue saturation before acting?

## Collision escalation phrasing

- "Duplicate release ID" should include whether the duplication also shared a contract target.
- "Parallel target collision" should include the exact target and the number of affected deployments.
- If the overlap was intentional, say so explicitly in the escalation note.

## Decision guardrail

- Do not cancel duplicate work until the collision summary and the queue view agree on which request should survive.
- When in doubt, serialize first and delete later.
- Capture that decision in the incident notes.

## Signer drift triage

- Start with `GET /deployments/signer-drift` when a retry appears to have different signing output than the original request.
- Filter to one release or contract first; broad signer comparisons are less actionable during an incident.
- Use `bySigner` to identify whether the drift clusters around one key or one environment.
- If digests drift but queue and retry pressure look normal, inspect request metadata before changing KMS configuration.
- Missing signer metadata should be treated as an observability gap, not proof of signer malfunction.

## Signer drift handoff notes

- Include the signer key ID and digest count when escalating possible signer inconsistency.
- Note whether missing algorithm or intent fields came from historical data or fresh requests.
- If responders confirm the drift is expected, capture the reason so future investigations can filter it out quickly.

## Signer drift review prompts

- Did the summary separate metadata gaps from real digest divergence?
- Did the handoff identify the signer key responsible for the drift?
- Did responders compare signer drift with retry history before escalating KMS?

## Escalation wording

- "Signer drift detected" should include the key ID and whether the drift was digest, algorithm, or missing metadata.
- Mention whether the drift affected one environment or several.

## Guardrail

- Do not rotate signer configuration based on drift alone without comparing request inputs first.

## Broadcast backlog triage

- Start with `GET /deployments/broadcast-backlog` when the queue looks healthy on paper but ready work is not leaving the service.
- Treat `attentionEnvironments` as the count of environments that need explicit operator review, not as a direct measure of worker saturation.
- `watch` means the environment has one clear warning signal, usually an old ready row or an approval-cleared row waiting on a worker claim.
- `critical` means the environment already has expired approvals or multiple stale ready rows; shift attention there before tuning concurrency.
- `expired-approval` buckets belong to release coordination, while `stale` buckets usually belong to worker or Redis investigation.

## Broadcast backlog operator sequence

1. Pull `GET /deployments/broadcast-backlog?environment=production`.
2. Review `attentionEnvironments` before drilling into one contract or release.
3. If the environment is `critical`, compare `expiredApprovals` against `approval-queue` before retrying anything.
4. If `watch` is driven by old ready rows, compare the same filter set against worker drain and queue saturation before adding workers.
5. Only open individual requests once the bucket distribution says whether the delay is approval, worker-claim, or stale ready time.

## Broadcast backlog handoff notes

- Record the environment and `attentionLevel` in handoff notes so the next engineer knows whether the backlog was merely visible or already urgent.
- If `oldestReadyMinutes` keeps growing while `inflightBroadcasts` stays flat, call out worker availability rather than chain health.
- If the backlog is approval-driven, note whether those rows were already approved or already expired; the follow-up action is different.

## Broadcast backlog review prompts

- Did the summary distinguish worker-claim delay from expired approval delay?
- Did the responder record which environment carried the critical attention level?
- Did the team compare backlog attention against worker drain before changing concurrency?

## Queue saturation triage

- Start with `GET /deployments/queue-saturation` when operators need to tell throughput pressure from outright failure pressure.
- `overloadedEnvironments` means pending or queueing work is already above the normal comfort zone for at least one environment.
- `watchEnvironments` means the queue is not overloaded yet, but confirmations are stacking up enough to deserve a follow-up check.
- A `watch` saturation should push responders toward confirmation and finality checks before they increase worker concurrency.
- If `overloaded` rises together with backlog attention, the service is falling behind at intake rather than only at chain confirmation.

## Queue saturation handoff notes

- Record the environment count that is `overloaded` versus merely `watch` so later responders know whether the queue was still absorbable.
- If one environment is overloaded while another is only watch, note that explicitly instead of summarizing both as "busy."
- Compare queue saturation against worker drain before concluding that the worker is the bottleneck.

## Finality lag triage

- Start with `GET /deployments/finality-lag` when queue pressure is modest but confirmations are not clearing at the expected rate.
- `delayedConfirmations` is the early warning bucket; it should trigger a quick network check before responders call the situation a chain incident.
- `attentionNetworks` counts networks that need review because they are delayed, lagging, or missing confirmation timestamps.
- Treat unknown confirmation starts as a critical instrumentation problem during an incident because they hide whether the lag is real or only apparent.

## Finality lag handoff notes

- Record the exact network that carried the critical attention level.
- Note whether the issue was delayed, lagging, or missing confirmation timestamps so the next responder knows whether to inspect RPC health or instrumentation first.
- Compare finality lag against queue saturation before blaming intake pressure for slow completion.

## Worker drain triage

- Start with `GET /deployments/worker-drain` when the pending queue is growing but it is unclear whether the worker can actually take more work right now.
- Treat the summary as a pre-flight check for the worker loop, not as a durable audit record.
- `acceptanceRate` is the fast answer to "if the worker looked right now, how much of the visible queue would it actually take?"
- `deferredRate` is the fast answer to "how much of the visible queue is still gated by approvals or other defer conditions?"
- `dominantDisposition=accepted` means the worker is broadly ready to keep pulling.
- `dominantDisposition=deferred` means the queue may look full while very little is actionable.
- `dominantDisposition=skipped` usually means the visible queue changed underneath the inspection or the selected rows are already stale.
- `requiresIntervention=true` should trigger a second check before anyone raises worker concurrency.

## Worker drain operator sequence

1. Pull `GET /deployments/worker-drain`.
2. Check whether `requested` is materially lower than expected.
3. If the queue snapshot is tiny, compare it against `summary-rollup` or `queue-saturation` before drawing conclusions.
4. If `deferredRate` is high, move immediately to approval and release coordination views.
5. If `acceptanceRate` is high but queue saturation still grows, inspect worker throughput and retry behavior instead of approvals.
6. If `skipped` is non-trivial, refresh the snapshot once before escalating because the queue may simply be changing quickly.
7. Record the dominant disposition in the handoff so later responders understand what the worker saw at the time.

## Worker drain interpretation

- High `acceptanceRate` with low finality throughput usually points downstream from the worker, not at the worker.
- High `deferredRate` with low failure counts usually means the service is waiting on humans or policy, not infrastructure.
- High `skipped` means the inspection view may have raced against another worker or status transition.
- `requested=0` is not healthy by itself; it only means the worker did not see pending rows in the current slice.
- A drain view dominated by `deferred` should not trigger retry tuning.
- A drain view dominated by `accepted` should not trigger approval escalation.

## Worker drain escalation phrasing

- "Worker is clear to drain" should include the current `acceptanceRate`.
- "Worker is mostly blocked" should include the current `deferredRate`.
- "Worker snapshot is unstable" should include the `skipped` count and whether a second sample matched it.
- Avoid saying "worker unhealthy" unless the drain view and the worker logs point to the same conclusion.

## Worker drain handoff notes

- Record the exact time of the snapshot because drain output is intentionally ephemeral.
- Include the queue filter assumptions if the team restricted the visible work before sampling the drain.
- If `requiresIntervention` is true, note whether the team chose approval follow-up, concurrency review, or no action.
- If the follow-up proved the drain view misleading, say so explicitly so the next engineer does not over-trust one sample.

## Worker drain review prompts

- Did the responder use worker drain to separate actionable queue from blocked queue?
- Did the handoff capture the dominant disposition instead of only pasting raw counts?
- Did the team compare the drain view against queue saturation before touching concurrency?

## Worker drain anti-patterns

- Do not treat one drain sample as proof of sustained worker health.
- Do not increase worker concurrency only because `requested` is high; first confirm `acceptanceRate` remains high too.
- Do not route a deferred queue to infrastructure owners without checking approval and policy summaries.
- Do not dismiss skipped rows as noise if they appear repeatedly across samples.

## Cross-checking worker drain with backlog

- `broadcast-backlog.attentionEnvironments > 0` plus `worker-drain.acceptanceRate` high usually means the worker can pull but something later in the path is slow.
- `broadcast-backlog.attentionEnvironments > 0` plus `worker-drain.deferredRate` high usually means the backlog is approval-shaped, not worker-shaped.
- `broadcast-backlog` showing mostly `awaiting-worker-claim` while worker drain shows mostly `accepted` can mean the queue changed between reads; refresh before escalating.
- `broadcast-backlog` showing mostly `stale` while worker drain shows `requested=0` usually means operators are looking at different slices.

## Cross-checking worker drain with queue saturation

- High `queue-saturation.overloadedEnvironments` with low `worker-drain.acceptanceRate` suggests the service is surfacing more pending work than the worker can truly act on.
- High `queue-saturation.watchEnvironments` with high `worker-drain.acceptanceRate` suggests the queue is fine but confirmations are backing up.
- If both views show stress, note which one moved first in the incident timeline.

## Suggested worker drain note template

- Snapshot time:
- Requested rows seen:
- Acceptance rate:
- Deferred rate:
- Dominant disposition:
- Immediate follow-up:
- Cross-check used:
- Final interpretation:

## Example worker drain readings

- `requested=5`, `acceptanceRate=80`, `deferredRate=0`:
  The worker likely has actionable work and approvals are not the blocker for this slice.
- `requested=5`, `acceptanceRate=20`, `deferredRate=60`:
  Most visible work is not ready to move; focus on approval and policy views first.
- `requested=2`, `acceptanceRate=0`, `deferredRate=0`, `skipped=2`:
  The sampled queue shifted underneath inspection or another worker already touched the same rows.
- `requested=0`:
  Confirm whether the queue truly drained or whether the filter set missed the active work.

## Questions to ask before changing worker settings

- Is the worker actually blocked, or is the queue dominated by deferred work?
- Does queue saturation show overload, watch, or neither for the same environment?
- Did finality lag move before or after the drain summary stopped accepting work?
- Are operators comparing the same environment and release slice across all summaries?
- Did the team capture a second sample before calling the worker healthy or unhealthy?

## Gas variance triage

- Use gas variance reporting when deployment retries look expensive or inconsistent across networks.
- Focus on `deploymentsWithOverrides` first; manual overrides explain surprising price spreads more often than provider turbulence does.
- `estimatedGasDeployments` helps distinguish normal policy output from operator intervention.
- `elevatedGasDeployments` should be reviewed together with retry and release urgency, not in isolation.
- High average gas on mainnet with low override usage can be normal during network volatility.
- High average gas on test networks is usually a policy or metadata problem, not a market problem.

## Gas variance operator sequence

1. Pull the gas variance summary for the affected environment or release.
2. Compare override usage against recent retry activity.
3. Check whether elevated gas is isolated to one network.
4. If elevated gas is broad but overrides are rare, inspect estimation policy before blaming operators.
5. If overrides dominate, capture who requested them before changing default policy.
6. Compare the same slice against release activity so one urgent release is not mistaken for global gas drift.

## Gas variance handoff notes

- Record whether elevated gas came from estimation or manual override paths.
- Note the highest-variance network explicitly.
- If the issue was expected because of chain conditions, say that clearly so later responders do not revisit it as a bug.
- If responders changed gas policy, capture the before and after summary values.

## Gas variance review prompts

- Did the team separate manual overrides from estimated gas behavior?
- Did the handoff identify whether one network or all networks were affected?
- Did responders compare gas variance against retry activity before changing defaults?

## Nonce gap triage

- Use nonce gap reporting when ready or broadcasting deployments appear stuck behind wallet sequencing.
- `walletsWithGaps` is the fastest answer to whether the issue is localized to one signer wallet or spread more widely.
- `blockedReadyDeployments` estimates how much ready work is still waiting behind nonce ordering.
- `largestGap` is a coarse severity signal, not a guarantee of lost work.
- A wallet with a gap and no blocked ready work may already be recovering on its own.
- A wallet with contiguous nonces and several ready deployments can still be bottlenecked by broadcast throughput instead of ordering.

## Nonce gap operator sequence

1. Pull the nonce gap summary for the affected environment or wallet.
2. Review `byWallet` before opening individual deployment records.
3. If one wallet has a gap, compare its blocked ready count against worker drain and broadcast backlog.
4. If several wallets have gaps at once, check Redis coordination and nonce lease expiration before retrying.
5. Only recreate or release nonce state after confirming the gap does not reflect an in-flight transaction.

## Nonce gap handoff notes

- Record the wallet address and the first missing nonce when escalating.
- Note whether blocked ready work exists behind the gap.
- If the team manually cleared or recreated a lease, capture that separately from the summary so later responders understand the intervention.
- If the gap resolved without intervention, say how quickly it cleared.

## Nonce gap review prompts

- Did the summary identify the specific wallet with the sequencing issue?
- Did the team compare nonce gaps against backlog and worker views before touching state?
- Did the handoff explain whether the gap was active, historical, or self-healed?

## Gas and nonce guardrails

- Do not loosen gas policy only because one urgent release used overrides.
- Do not release nonce state purely from a summary view without checking whether the supposedly missing nonce is still in flight.
- Do not call a queue "stuck on nonce" until worker drain and backlog views agree that ready work is waiting.
- Do not call gas behavior "bad estimates" until override usage is ruled out.

## Suggested note template for gas and nonce incidents

- Environment:
- Release or wallet scope:
- Elevated gas count:
- Override usage:
- Wallets with gaps:
- First missing nonce:
- Related backlog signal:
- Action taken:
- Follow-up needed:

## Example gas variance readings

- High `elevatedGasDeployments` on mainnet and near-zero overrides:
  Check network conditions and estimation policy before paging release managers.
- High overrides on one release and one network:
  Treat it as a release-level exception until other summaries show broader drift.
- Flat average gas with rising retries:
  The root cause is probably not pricing.

## Gas variance endpoint

- `GET /deployments/gas-variance` summarizes gas price spread, override usage, and source mix across a filtered deployment set.
- Use it when release engineers suspect retries or manual overrides are inflating cost.
- `byNetwork` shows whether the variance is isolated to one chain environment.
- `bySource` shows whether the spread came from estimation, retry tuning, or manual override paths.

## Example gas variance response

```json
{
  "deploymentsWithGas": 4,
  "deploymentsWithOverrides": 1,
  "estimatedGasDeployments": 3,
  "elevatedGasDeployments": 1,
  "averageGasPriceGwei": 46.5,
  "byNetwork": [
    {
      "network": "mainnet",
      "deploymentCount": 2,
      "overrideCount": 1,
      "elevatedGasDeployments": 1,
      "averageGasPriceGwei": 71.5
    }
  ],
  "bySource": [
    {
      "source": "estimate",
      "deploymentCount": 3,
      "networks": ["mainnet", "rinkeby"]
    }
  ]
}
```

## Gas variance cross-checks

- Compare gas variance against retry exhaustion before raising price ceilings.
- Compare gas variance against release activity before treating one urgent release as a policy-wide issue.
- Compare gas variance against signer drift only if gas overrides appear to coincide with changed signing inputs.

## Gas variance interpretation

- `attentionNetworks=0` usually means gas spread exists but does not obviously require intervention.
- `attentionLevel=watch` means one network already shows either override usage or elevated gas and deserves a second look.
- `attentionLevel=critical` means overrides and elevated gas are compounding on the same network; capture that explicitly before changing policy.
- If average gas is stable but the attention level rises, focus on the shape of the outliers rather than the mean.

## Gas variance bucket reading

- `override-elevated` means the most expensive path is also manual; review the release decision before the default policy.
- `override` means operators changed gas, but not necessarily into a dangerous range.
- `estimated-elevated` means the policy or market drove high pricing without operator intervention.
- `retry-tuned` means retries are shaping gas more than the initial estimate path.
- `steady` means the network is present in the sample but not driving the current concern.

## Gas variance review guardrails

- Do not call override usage bad by default; check whether the release had an explicit urgency exception.
- Do not call estimated gas bad by default; compare the same window against chain conditions.
- If `override-elevated` appears on only one network, keep the remediation narrow.
- If `retry-tuned` dominates without elevated gas, the problem may be retry churn rather than fee ceilings.
- Capture which bucket drove the final decision.
- Re-check the same bucket after any policy change.

## Example nonce gap readings

- One wallet with a gap and several blocked ready deployments:
  Treat it as a live sequencing issue and compare against Redis coordination immediately.
- Several wallets with no blocked ready deployments:
  The gaps may be historical or already draining; confirm before intervening.
- No gaps but high ready backlog:
  Focus on worker claim and broadcast flow instead of sequencing.
- Capture whether the gap was active on the latest sample.
- Capture whether gas overrides were operator-driven or policy-driven.

## Nonce gap endpoint

- `GET /deployments/nonce-gaps` summarizes wallet-level nonce continuity across a filtered request set.
- `attentionWallets` counts wallets whose sequencing state deserves follow-up.
- `duplicateNonceWallets` counts wallets where the same reserved nonce appears more than once in the filtered set.
- `critical` wallet attention means there is both a visible gap and ready work behind it.
- `watch` wallet attention means the wallet is not conclusively broken yet, but the queue shape is worth watching.
- Use `byWallet` to decide whether the follow-up belongs to one signer wallet or to broader coordination state.

## Nonce gap interpretation

- A duplicate nonce without a gap is still dangerous because it can mean competing work claimed the same sequencing slot.
- `duplicateNonceWallets > 0` should trigger lease and coordination review before manual retry.
- `watch` without gaps usually means the queue is bunching on one wallet but not yet conflicting.
- If attention rises because of duplicates instead of gaps, capture that difference in the handoff; the remediation path is different.

## Nonce gap duplicate review

- Check whether the duplicate nonce sits on the same release or on unrelated releases sharing one wallet.
- Check whether one of the rows is already confirming before assuming the duplicate is still live.
- If the duplicate came from a retry, compare retry timing before releasing any lease state.
- If duplicate reuse spans environments, confirm whether the wallet should have been shared at all.
- Record whether the duplicate was active, historical, or already self-healed.
- Re-check the same wallet after intervention.
- Prefer narrowing the incident to one wallet before broad queue changes.
- Capture whether the duplicate touched ready, broadcasting, or confirming rows.
- Capture whether a retry created the duplicate.
- Capture whether a manual lease clear was required.
- Avoid broad signer changes from one duplicated nonce alone.
- Compare the duplicate wallet against release collision data if one release dominates it.
- If the duplicate vanishes on refresh, note that the condition may have been transient.
- Keep the remediation wallet-specific unless several wallets show the same pattern.

## Signing latency triage

- Use signing latency reporting when retries look normal but preparation still feels slow before broadcast.
- Focus on `unknownSignedAt` first, because missing timing data makes every other conclusion weaker.
- `delayedSigningDeployments` is the operator-friendly count for "how many requests spent too long waiting to be signed."
- Compare signer latency by key before changing KMS settings; one hot signer does not mean the whole signing path is unhealthy.
- Fast signing with slow queue movement points downstream from KMS, not at KMS.
- Delayed signing with healthy queue movement can still be acceptable for one emergency release if the signer key is under expected load.

## Signing latency operator sequence

1. Pull the signing latency summary for the affected release or signer.
2. Check whether `unknownSignedAt` is non-zero.
3. If timing data is missing, confirm whether the gap is historical or current before escalating.
4. If one signer dominates the delayed set, compare it against release activity and signer drift.
5. If several signers are delayed at once, inspect KMS and request volume before changing retry behavior.
6. Record whether the concern was slow signing, missing timing, or both.

## Signing latency handoff notes

- Record the signer key ID involved.
- Note whether delays were isolated to one release or one environment.
- If timing data was missing, say whether the team trusted older rows less than current ones.
- If KMS was healthy and delays persisted, record which downstream view redirected the investigation.

## Signing latency review prompts

- Did the team separate slow signing from missing timing instrumentation?
- Did responders compare signer latency against signer drift before escalating KMS?
- Did the handoff capture the signer key ID and the affected release slice?

## Signing latency endpoint

- `GET /deployments/signing-latency` summarizes how long requests waited from creation to recorded signing.
- `attentionSigners` counts signer keys that deserve explicit operator review.
- `critical` signer attention means delayed signing has accumulated or the timing data is incomplete.
- `watch` signer attention means the signer shows some delay but not enough evidence yet for a KMS-wide conclusion.

## Signing latency interpretation

- `fastSigningDeployments` helps separate a few outliers from a generally healthy signer path.
- High fast-signing counts with one delayed signer usually mean the issue is isolated rather than systemic.
- A signer can be `critical` because of missing timestamps even when average latency looks low.
- If `unknownSignedAt` falls after instrumentation changes but delays stay high, the problem moved from visibility to performance.

## Signing latency cross-checks

- Compare signing latency against approval handoff before blaming preparation latency on KMS alone.
- Compare signing latency against queue saturation if requests are created in bursts.
- Compare signer attention against signer drift before changing key routing or rotation.
- Re-check the same signer after KMS or configuration changes so the incident note captures whether the attention level actually moved.

## Signing latency drill

1. Pull `GET /deployments/signing-latency` for the affected environment or release.
2. Check `attentionSigners` before opening one signer in isolation.
3. If the signer is `critical` because of `unknownSignedAt`, verify whether current traffic still lacks timestamps.
4. If the signer is `critical` because of delays, compare against approval handoff and queue saturation before changing KMS settings.
5. If one signer is only `watch`, collect one more sample before escalating.
6. Record whether the decisive signal was delay volume, missing timestamps, or relative isolation.

## Signing latency handoff notes

- Include the signer key ID and its attention level.
- Include whether the delayed rows were concentrated on one release or spread across releases.
- Include whether the same signer also appeared in signer drift or retry incidents.
- Include whether the team trusted the timing data fully.
- If timing data was repaired during the incident, note whether the performance concern remained afterward.

## Signing latency review prompts

- Did the team separate one slow signer from a system-wide slowdown?
- Did the team identify whether the critical state came from missing timestamps or slow signing?
- Did the handoff capture whether other summaries agreed with the signing-latency interpretation?

## Signing latency example response

```json
{
  "signedDeployments": 4,
  "delayedSigningDeployments": 2,
  "unknownSignedAt": 1,
  "fastSigningDeployments": 1,
  "averageSigningMinutes": 6.8,
  "attentionSigners": 1,
  "bySigner": [
    {
      "signerKeyId": "kms-prod",
      "deploymentCount": 3,
      "delayedSigningDeployments": 2,
      "averageSigningMinutes": 8.3,
      "unknownSignedAt": 1,
      "attentionLevel": "critical"
    }
  ],
  "buckets": [
    {
      "bucket": "delayed",
      "deploymentCount": 2,
      "signers": ["kms-prod"]
    },
    {
      "bucket": "unknown",
      "deploymentCount": 1,
      "signers": ["kms-prod"]
    }
  ]
}
```

## Signing latency guardrails

- Do not rotate a signer key purely from one delayed sample.
- Do not call the signer path healthy simply because some rows are fast.
- Do not compare average signing time across different release mixes without noting the scope.
- Do not treat missing timestamps as harmless if they sit on the same signer under investigation.

## Signing latency quick questions

- Is the signer slow, or is the timing missing?
- Is one signer isolated, or are several signers moving together?
- Did the release mix change between samples?
- Did approval timing already explain part of the delay?
- Was the same signer critical twice in a row?
- Did the team re-sample after any KMS change?
- Did the handoff capture the signer attention level?
- Did another summary contradict the signer view?
- Did missing timestamps skew the average?

## Approval handoff triage

- Use approval handoff reporting when approval queues are moving, but it is unclear how quickly they are moving or who is actually clearing them.
- `averageApprovalMinutes` is the coordination tempo signal, not a hard SLO by itself.
- `overrideApprovals` should stay rare; a spike usually means release pressure is outrunning normal process.
- `unknownApprovalTimes` means the process technically completed but the timeline is too weak to trust for pacing decisions.
- Compare pending approvals against approval expiry before assuming the handoff process is healthy.

## Approval handoff operator sequence

1. Pull the approval handoff summary for the affected environment or release.
2. Check whether pending work is flat, rising, or already converting into approved rows.
3. If override approvals are rising, identify whether the same approver or release train dominates them.
4. If timing data is weak, use queue position and expiry views rather than handoff averages.
5. If one approver is clearing most work, note the single-person dependency before the next handoff.
6. Compare approval handoff tempo against backlog attention to see whether queue pain is already turning into broadcast delay.

## Approval handoff handoff notes

- Record the primary approver and whether overrides were involved.
- Note whether the queue was blocked on pending approvals or moving slowly through normal approvals.
- If one release needed repeated overrides, capture that separately from the summary.
- If the timing gap was instrumentation-only, say so explicitly.

## Approval handoff review prompts

- Did the team identify who was actually clearing approvals?
- Did responders separate slow approvals from missing approval timing?
- Did the handoff capture whether override approvals were routine or exceptional?

## Approval handoff endpoint

- `GET /deployments/approval-handoffs` summarizes who is clearing approvals, how quickly, and with what override rate.
- `attentionApprovers` counts approvers whose timing or override pattern deserves follow-up.
- `critical` approver attention means slow approvals and overrides are both present in the same slice.
- `watch` approver attention means the tempo or override pattern alone deserves review.

## Approval handoff interpretation

- One `watch` approver does not necessarily mean the approval process is unhealthy; it may mean one urgent release skewed the sample.
- A `critical` approver with low volume is still important if the same person is the single release gate for production.
- Rising `averageApprovalMinutes` with flat pending counts usually means approvals are moving but too slowly for the current pace.
- Rising overrides with flat approval time usually means process pressure more than reviewer availability.
- `unknownApprovalTimes` weakens any conclusion about reviewer speed; call that out explicitly.

## Approval handoff drill

1. Pull `GET /deployments/approval-handoffs` for the affected environment or release.
2. Check `attentionApprovers` before focusing on one person or one release.
3. If one approver is `critical`, confirm whether overrides and slow approvals are happening in the same release slice.
4. If approvals are slow without overrides, compare the queue position and expiry views before escalating process exceptions.
5. If overrides are high but approvals are fast, capture whether the team is intentionally trading rigor for release pace.
6. Re-check the same scope after staffing or process changes.

## Approval handoff handoff notes

- Record the primary approver, attention level, and release scope.
- Record whether the decisive signal was override volume, slow approvals, or missing timing.
- Record whether approvals were concentrated in one environment.
- Record whether expiry pressure was already rising in the same slice.
- Record whether the queue actually improved after the intervention.

## Approval handoff example response

```json
{
  "pendingApprovals": 3,
  "approvedDeployments": 4,
  "overrideApprovals": 2,
  "averageApprovalMinutes": 11.2,
  "unknownApprovalTimes": 1,
  "attentionApprovers": 1,
  "byApprover": [
    {
      "approvedBy": "alex",
      "deploymentCount": 3,
      "overrideApprovals": 2,
      "averageApprovalMinutes": 12.5,
      "attentionLevel": "critical"
    }
  ],
  "buckets": [
    {
      "bucket": "approved-with-override",
      "deploymentCount": 2,
      "approvalStatuses": ["approved"]
    },
    {
      "bucket": "awaiting-approval",
      "deploymentCount": 3,
      "approvalStatuses": ["pending"]
    }
  ]
}
```

## Approval handoff cross-checks

- Compare approval handoffs against approval expiry before assuming the queue can absorb more waiting.
- Compare approval handoffs against broadcast backlog if approved work is not leaving the service.
- Compare approval handoffs against worker drain when operators claim "the queue is blocked"; it may be approved work waiting downstream instead.
- Compare approval handoffs against release activity before treating one exceptional approver pattern as normal process.

## Approval handoff guardrails

- Do not call one approver a bottleneck without checking whether they owned most of the sampled work by design.
- Do not normalize high override rates just because a release succeeded.
- Do not compare approver speed across environments without accounting for different approval policies.
- Do not trust the average alone when timing data is incomplete.
- Do not assume faster approvals reduced risk if override usage rose at the same time.

## Approval handoff review prompts

- Did the team identify whether the process issue was speed, overrides, or observability?
- Did the team note whether one approver became a hidden dependency?
- Did the handoff explain whether the intervention changed queue behavior or only approval timing?
- Did responders compare the approval handoff view against expiry and backlog views before changing policy?

## Approval handoff quick questions

- Who was clearing the work?
- Were overrides rare or routine?
- Was the queue actually waiting on approvals, or only on approved work downstream?
- Was the same approver critical twice in a row?
- Did missing timestamps distort the average?

## Suggested approval handoff note template

- Scope:
- Primary approver:
- Attention level:
- Pending approvals:
- Override approvals:
- Average approval minutes:
- Unknown timing rows:
- Cross-check used:
- Decision taken:
- Follow-up:

## Manifest drift triage

- Use manifest drift reporting when a release appears to behave differently across deployments even though the release ID stayed the same.
- `driftedReleases` is the first answer to whether one release name actually maps to multiple manifest shapes.
- `driftedDeployments` shows how much of the current slice is affected by that inconsistency.
- Missing manifest versions are more serious than missing digests because they break the most basic comparison path.
- Missing digests without version drift still matter because they weaken change verification.

## Manifest drift endpoint

- `GET /deployments/manifest-drift` summarizes manifest version and digest consistency by release ID.
- `byRelease` shows how many manifest versions and digests appeared for each release.
- `critical` release attention means the release drifted or is missing version data.
- `watch` release attention means the release is mostly consistent but still lacks digest coverage.

## Manifest drift operator sequence

1. Pull `GET /deployments/manifest-drift` for the affected release or environment.
2. Check whether the release is actually drifted before debugging infrastructure symptoms.
3. If one release is critical, compare it against signer drift and gas variance before retrying.
4. If manifest data is missing, confirm whether the gap is historical or current.
5. Record whether the issue was real drift, missing metadata, or both.

## Manifest drift handoff notes

- Record the affected release ID and attention level.
- Record whether drift came from version count, digest count, or missing metadata.
- Record whether multiple environments shared the same drift.
- Record whether the team halted, retried, or serialized the release after confirming drift.

## Manifest drift example response

```json
{
  "trackedReleases": 2,
  "driftedReleases": 1,
  "driftedDeployments": 3,
  "missingManifestVersions": 1,
  "missingManifestDigests": 2,
  "byRelease": [
    {
      "releaseId": "rel-17",
      "deploymentCount": 3,
      "manifestVersionCount": 2,
      "manifestDigestCount": 2,
      "missingManifestVersions": 0,
      "missingManifestDigests": 0,
      "attentionLevel": "critical"
    }
  ],
  "buckets": [
    {
      "bucket": "tracked-manifest",
      "deploymentCount": 3,
      "releases": ["rel-17"]
    }
  ]
}
```

## Manifest drift guardrails

- Do not call a release healthy just because the release ID matches.
- Do not assume missing digest data is harmless if the release is being retried.
- Do not retry a drifted release broadly until the team agrees which manifest should win.
- Do not treat one historical missing field as proof of current drift without checking the time scope.

## Manifest drift quick questions

- Did the release drift, or is metadata merely missing?
- Did the same drift appear across environments?
- Did retries happen before or after the drift was visible?
- Did the team capture which manifest should be treated as canonical?
- Was the same release still active after the drift was found?
- Did missing metadata hide the first sign of drift?
- Did another summary reinforce the manifest finding?
- Did the team re-check after serialization or rollback?

## Rollback timing triage

- Use rollback timing reporting when cleanup work is occurring but it is unclear whether rollback execution is fast enough to unblock retries.
- `delayedRollbacks` shows whether rollback work is becoming its own incident surface.
- `unknownRollbackEndings` means rollback started but the service cannot yet prove completion.
- Slow rollback timing can be worse than outright failures during a hot release because it blocks both recovery and safe retry.

## Rollback timing endpoint

- `GET /deployments/rollback-timing` summarizes rollback duration and completion visibility by environment.
- `completedRollbacks` tells operators how much cleanup finished inside the current slice.
- `delayed` buckets indicate rollback work that completed but took materially longer than expected.
- `incomplete` buckets indicate rollback work that started without a recorded completion marker.

## Rollback timing operator sequence

1. Pull `GET /deployments/rollback-timing` for the affected environment or release.
2. Check whether rollback delay or rollback incompleteness is the bigger issue.
3. If completions are missing, compare against audit history before retrying.
4. If timing is slow but complete, compare against queue and release pressure before changing rollback tooling.
5. Record whether the issue was slow cleanup, incomplete cleanup, or both.

## Rollback timing handoff notes

- Record the environment, delayed rollback count, and incomplete rollback count.
- Record whether the same release still had active retry pressure.
- Record whether cleanup delay blocked safe retry decisions.
- Record whether the team used manual cleanup outside the normal rollback path.

## Rollback timing example response

```json
{
  "rollbackDeployments": 3,
  "completedRollbacks": 2,
  "delayedRollbacks": 1,
  "averageRollbackMinutes": 18.5,
  "unknownRollbackEndings": 1,
  "byEnvironment": [
    {
      "environment": "production",
      "deploymentCount": 2,
      "completedRollbacks": 2,
      "delayedRollbacks": 1,
      "averageRollbackMinutes": 18.5,
      "unknownRollbackEndings": 0
    }
  ],
  "buckets": [
    {
      "bucket": "delayed",
      "deploymentCount": 1,
      "environments": ["production"]
    }
  ]
}
```

## Rollback timing guardrails

- Do not call cleanup finished just because rollback started.
- Do not approve broad retries while rollback completions remain unknown.
- Do not treat slow cleanup as harmless if the same release is still under pressure.
- Do not compare rollback timing across environments without noting different failure severity and cleanup scope.

## Rollback timing quick questions

- Was cleanup slow, incomplete, or both?
- Did the same release still have pending retries?
- Did manual cleanup happen outside the tracked rollback path?
- Did rollback timing improve after intervention?
- Was the delay isolated to one environment?
- Did another summary confirm cleanup pressure?
- Did the handoff capture whether retries stayed blocked?
- Did the team re-sample after cleanup?
- Were unknown endings resolved or only deferred?
- Did the release remain active during cleanup?

## Throughput triage

- Use throughput reporting when operators need to decide whether the deployment service is moving work through end-to-end or simply accumulating active rows.
- `averageCompletionMinutes` shows how long finished work took, while `stalledActiveDeployments` shows whether unfinished work is aging in place.
- High completed throughput with a small stalled set usually means the service is busy, not necessarily unhealthy.
- Low completed throughput with rising stalled active work usually means the service is not actually converting queue pressure into outcomes.

## Throughput endpoint

- `GET /deployments/throughput` summarizes completed, failed, active, and stalled deployment flow by environment.
- `completed` buckets show rows that finished the lifecycle inside the current slice.
- `stalled-active` buckets show active rows whose transition age suggests they are not moving.
- Use `byEnvironment` to decide whether the slowdown is local or broad.

## Throughput operator sequence

1. Pull `GET /deployments/throughput` for the affected environment or release window.
2. Check whether the main problem is low completion, high failure, or stalled active work.
3. If stalled active work is high, compare against queue saturation and finality lag.
4. If completions are healthy but failures are high, move to failure and rollback views instead of throughput tuning.
5. Record whether the service was slow, failing, or merely busy.

## Throughput example response

```json
{
  "totalDeployments": 6,
  "completedDeployments": 3,
  "failedDeployments": 1,
  "activeDeployments": 2,
  "averageCompletionMinutes": 14.7,
  "stalledActiveDeployments": 1,
  "byEnvironment": [
    {
      "environment": "production",
      "deploymentCount": 4,
      "completedDeployments": 2,
      "failedDeployments": 1,
      "activeDeployments": 1,
      "averageCompletionMinutes": 16,
      "stalledActiveDeployments": 1
    }
  ],
  "buckets": [
    {
      "bucket": "stalled-active",
      "deploymentCount": 1,
      "environments": ["production"]
    }
  ]
}
```

## Throughput guardrails

- Do not call the system slow only from average completion time if active work is still moving.
- Do not call the system healthy only from completion count if stalled active work is rising.
- Do not compare throughput across environments without noting different release mixes.
- Do not treat stalled active work as identical to failures; the next action may differ sharply.

## Throughput handoff notes

- Record whether the service was busy, slow, or stalled.
- Record which environment dominated stalled active work.
- Record whether failures or active stalls were the stronger signal.
- Record which cross-check confirmed the conclusion.

## Throughput quick questions

- Was active work actually moving?
- Was throughput low because of failure, stall, or low intake?
- Did one environment distort the overall average?
- Did the same slowdown remain after the next sample?

## Audit coverage triage

- Use audit coverage reporting when responders can see deployment rows but still cannot tell whether the row carries enough context to diagnose the next action.
- `incompleteAuditDeployments` is the main signal that operators may need to open raw audit history too early.
- `unsigned` rows are not automatically bad; pending rows may legitimately lack signer data.
- `incomplete` rows are the ones to treat as observability debt during incident response.

## Audit coverage endpoint

- `GET /deployments/audit-coverage` summarizes transition, phase, and signer coverage across the filtered deployment slice.
- Use it before assuming the incident is confusing because of system behavior; it may be confusing because the row is under-instrumented.

## Audit coverage operator sequence

1. Pull `GET /deployments/audit-coverage` for the affected environment or release.
2. Check whether incomplete coverage is concentrated in one environment.
3. If incomplete rows dominate, open raw audit history before retrying or reclassifying failures.
4. If coverage is healthy, move back to queue, retry, or signer summaries instead of spending more time on observability.

## Audit coverage handoff notes

- Record whether the main gap was missing transitions, missing phase, or missing signer context.
- Record whether the same gap affected only pending rows or later phases too.
- Record whether the team treated the issue as observability debt or as a live blocker.

## Audit coverage interpretation

- `latePhaseWithoutSigner` is more serious than a missing signer on pending rows because it weakens correlation after the request already moved into execution.
- High incomplete coverage on one environment often means rollout-order instrumentation drift, not a global outage.
- Healthy coverage does not mean the deployment is healthy; it only means the operator can reason about it from the summary row.

## Release cadence triage

- Use release cadence reporting when one release seems noisy and operators need to know whether it is expanding broadly, clustering tightly, or jumping between environments.
- `burstReleases` shows releases that concentrated several deployments into a short window.
- `multiEnvironmentReleases` shows releases that were already moving across more than one environment in the sampled slice.
- `shared` cadence is not automatically risky, but it changes how responders compare incidents across environments.

## Release cadence endpoint

- `GET /deployments/release-cadence` summarizes release spread, environment reach, and burstiness.
- Use it before assuming a release incident is isolated to one environment or one deployment attempt.

## Release cadence operator sequence

1. Pull `GET /deployments/release-cadence` for the affected release window.
2. Check whether the release is bursty, shared across environments, or steady.
3. If the release is bursty, compare it against queue and signer pressure before adding more concurrency.
4. If the release is shared, compare environment-specific symptoms before calling the issue global.

## Release cadence handoff notes

- Record whether the release was bursty or merely broad.
- Record which environments were already involved.
- Record whether the cadence shape changed after intervention.

## Release cadence interpretation

- `productionHeavyReleases` highlights releases already doing significant work in production even if they are not technically bursty.
- A `production-heavy` cadence often deserves more caution than a shared non-production cadence.
- If a release is both shared and production-heavy across samples, capture that explicitly before treating the issue as local.

## Failure recovery triage

- Use failure recovery reporting when the failed set is growing and responders need to know whether those failures are actually recoverable, already recovered, or effectively dead-ended.
- `pendingRecoveryDeployments` is the working set that may still justify targeted retry or operator attention.
- `exhaustedRecoveries` means the failed set is retryable in theory but no longer inside the normal attempt budget.
- `recoveredDeployments` is useful for proving that the incident class is movable, not just that it exists.

## Failure recovery endpoint

- `GET /deployments/failure-recovery` summarizes recovery posture by failure category and retry budget state.
- Use it after failure rollup but before changing retry behavior broadly.

## Failure recovery operator sequence

1. Pull `GET /deployments/failure-recovery` for the affected environment or failure category.
2. Check whether the problem is mainly pending recovery, exhausted recovery, or blocked failures.
3. If recovered rows already exist in the same category, compare their path before declaring the category unrecoverable.
4. If exhaustion dominates, compare the same slice against retry exhaustion and rollback timing before raising the retry budget.

## Failure recovery interpretation

- `blockedFailures` means policy, approval, or some other rule is stopping recovery before the retry budget even matters.
- A category with both recovered and exhausted rows usually needs tighter targeting rather than a blanket retry decision.
- If recovered rows exist but pending recovery is still rising, the category is movable but the intervention path is lagging.

## Validation drift triage

- Use `GET /deployments/validation-drift` when the same release looks inconsistent before broadcast.
- Treat mixed validation results inside one release as a release-shape problem before treating it as worker failure.
- Missing validation results should be treated as instrumentation debt during a hot release because they hide whether the release is genuinely drifting.
- `productionDriftedDeployments` is the fastest signal that the inconsistency has already reached the riskiest environment.

## Validation drift handoff notes

- Record the release ID and whether the drift came from mixed validation results or mixed validation modes.
- Record whether production carried any of the drifted deployments.
- Record whether missing validation results were historical or part of the current release train.
- Compare the same release against manifest drift before broad retries.

## Approval override triage

- Use `GET /deployments/approval-overrides` when responders suspect the release process is bypassing normal review too often.
- Missing override reasons are more urgent than override volume by itself because they weaken the audit trail for later review.
- `attentionEnvironments` tells operators whether the override pattern is isolated or already spreading between staging and production.
- A watch-level approver pattern may be acceptable for one hotfix, but repeated critical rows need explicit follow-up.

## Approval override handoff notes

- Record the primary approver, environment, and whether the override reason was captured.
- Record whether override usage was concentrated in production.
- Record whether the same approver carried both routine approvals and exception approvals in the same slice.
- Re-check the same scope after release coordination changes instead of assuming the pattern self-corrected.

## Combined signer and approval guardrails

- Do not blame KMS for slow preparation until approval timing and queue position are ruled out.
- Do not call approval handoff healthy simply because approvals exist; check how long they took and whether overrides dominated.
- Do not compare approval averages across environments without checking whether one environment requires far more manual review.
- Do not compare signer keys without matching them to the same release or environment slice first.

## Suggested note template for signer and approval incidents

- Environment or release scope:
- Signer key involved:
- Delayed signing count:
- Missing signing timestamps:
- Pending approvals:
- Average approval minutes:
- Override approvals:
- Primary approver:
- Next action:

## Example signer latency readings

- One signer delayed, no drift, and healthy queue pressure:
  Investigate signer throughput first.
- Several signers delayed with missing timestamps:
  Treat it as an observability problem until KMS health says otherwise.
- Fast signing but rising backlog:
  Look at worker and broadcast summaries instead of KMS.

## Example approval handoff readings

- Low pending count but high average approval minutes:
  The queue is moving, but too slowly for the current release pace.
- High override count on one approver:
  The release process is bypassing normal coordination through one person.
- Pending approvals flat, expiry rising:
  The handoff path is not clearing work fast enough to prevent decay.
- Capture whether the team trusted the timing data.
- Capture whether one approver became a release bottleneck.
