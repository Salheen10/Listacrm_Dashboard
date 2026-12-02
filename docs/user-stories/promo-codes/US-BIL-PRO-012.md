# US-BIL-PRO-012 — Retry a Failed Stripe Synchronization from Backoffice

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing / Promo Codes · Stripe integration |
| Story Split Context | Split story 12 of 16. New. Owns how a sync failure is surfaced to operators and how they retry it. The failure itself originates in US-BIL-PRO-001 (ALT 6–8). |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin, Support (read-only) |
| Priority | P0 |
| Source Basis | Baseline US-BIL-PRO-001 ALT(6) "allows controlled retry"; Backoffice prototype list and detail; Executive Overview alert. |
| Change vs baseline | New story. The baseline required a retry to be possible but did not say where or how. |

## Description

As an authorized Backoffice Promo Admin, I want to see clearly when a promo code failed to synchronize with Stripe and retry it myself, so that a temporary provider problem does not leave a campaign code unusable until an engineer intervenes.

## Business Goal

Make Stripe sync failures visible and recoverable by operators, so that non-redeemable codes are noticed before customers try them.

## Primary Path

1. A promo is saved but its Stripe synchronization fails.
2. The promo shows status Sync failed and Stripe status Failed in the list and on its detail page.
3. The detail page shows a banner stating that the code is not redeemable and why.
4. The Executive Overview shows an alert for the failed promo that links to its detail page.
5. The admin chooses Retry sync in the list row, or Retry Stripe sync on the detail page.
6. The status changes to Syncing and the action is disabled.
7. The system retries with the original idempotency key, reconciling any object Stripe already created.
8. On success, Stripe status becomes Synced, references are stored, and the promo status resolves to Active or Scheduled from its dates.
9. The audit trail records the retry and its outcome, and a confirmation is shown.

## Alternative Paths

- **ALT(1) — Retry Fails Again:** Status returns to Sync failed with the latest typed reason. The admin can retry again.
- **ALT(2) — Permanent Rejection:** If Stripe rejects the configuration as invalid, the reason is shown and retry will not help; the admin must create a corrected promo.
- **ALT(3) — Object Already Exists at Stripe:** The earlier attempt succeeded at Stripe but the response was lost. The retry links the existing objects and creates nothing new.
- **ALT(4) — Validity Ended Meanwhile:** If `end_at` passed while the promo was failed, a successful retry yields status Expired.
- **ALT(5) — Double Click or Two Admins:** Only one retry runs at a time for a promo; a second request while Syncing is ignored.
- **ALT(6) — Automatic Retry:** The system may retry transient failures automatically with backoff; the manual action remains available once automatic attempts are exhausted.
- **ALT(7) — Read-only Role:** Support sees the failure and its reason but not the retry action.
- **ALT(8) — Unauthorized:** Denied server-side and audited.

## Functional Requirements

- The system must show a distinct Sync failed status for promos whose Stripe synchronization failed.
- The system must keep a sync-failed promo non-redeemable.
- The system must show a typed, human-readable failure reason without secrets or raw provider payloads.
- The system must offer a retry action on the list row and on the detail page to authorized admins.
- The system must show a Syncing state and prevent concurrent retries for the same promo.
- The system must retry with the original idempotency key and reconcile existing Stripe objects before creating new ones.
- The system must resolve the promo status from its dates and deactivation state after a successful retry.
- The system must write audit events for the retry request and for its outcome.
- The system must raise an operational alert on the Executive Overview for each sync-failed promo, linking to its detail, and clear it once the promo is synced.
- The system must distinguish transient failures from permanent rejections in the reason shown.

## Nonfunctional Requirements

- A retry must be idempotent: any number of retries results in exactly one Stripe coupon and one promotion code.
- The retry must time out and report failure rather than leave the promo in Syncing indefinitely.
- Retry requests must be permission-checked and rate limited per promo.
- Failures must be observable in monitoring with the promo identifier and correlation key.

## Validations & Limitations

- Retry is available only in status Sync failed.
- Retry does not change the promo's configuration; a rejected configuration needs a new promo.
- Drafts are never synced and have no retry.
- Automatic retry policy (attempts and backoff) is defined by Engineering and is not user-configurable in R1.

## Acceptance Criteria

- **AC(1) — Failure Is Visible:** Given a promo whose sync failed, When the list and its detail are viewed, Then status reads Sync failed, Stripe reads Failed, and the detail shows the not-redeemable banner.
- **AC(2) — Not Redeemable:** Given a sync-failed promo inside its validity window, When a workspace applies the code, Then it is rejected as unavailable.
- **AC(3) — Successful Retry:** Given a sync-failed promo inside its validity window, When an admin retries and Stripe succeeds, Then Stripe status is Synced, references are stored, and status is Active.
- **AC(4) — No Duplicate Objects:** Given the first attempt created the coupon at Stripe but timed out, When the admin retries, Then exactly one coupon and one promotion code exist at Stripe.
- **AC(5) — Syncing State:** Given a retry is in progress, When the page is viewed, Then the action reads "Syncing with Stripe…", is disabled, and a second request is not processed.
- **AC(6) — Retry Fails:** Given Stripe is still unavailable, When the admin retries, Then status returns to Sync failed, the reason is updated, and the failed retry is in the audit trail.
- **AC(7) — Scheduled After Retry:** Given a sync-failed promo whose `start_at` is in the future, When the retry succeeds, Then status is Scheduled.
- **AC(8) — Alert Raised and Cleared:** Given one sync-failed promo, When the Executive Overview loads, Then an alert names the code and links to it; When the promo is synced, Then the alert is gone.
- **AC(9) — Audit Trail:** Given a successful retry, When the audit trail is viewed, Then it shows "Stripe sync retried" followed by the synced event, each with actor and UTC time.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Not redeemable banner | Not redeemable. The promo code was saved but Stripe synchronization failed. Review the provider error and retry — retrying never creates a duplicate Stripe object. |
| Action labels | Retry sync (list) · Retry Stripe sync (detail) |
| In progress | Syncing with Stripe… |
| Retry succeeded | Stripe sync completed. Promo code {code} is now {status}. |
| Retry failed | Stripe synchronization failed again: {reason}. |
| Permanent rejection | Stripe rejected this configuration: {reason}. Create a corrected promo code. |
| Overview alert | 1 promo code failed Stripe sync — {code} is not redeemable until the sync is retried. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| promo_code_id | UUID | Required | Read-only | ListaCRM | Target of the retry |
| stripe_sync_status | Enum | Required | Read-only | System | Pending / Synced / Failed |
| stripe_failure_reason | String | Optional | Read-only | Stripe adapter | Typed, sanitized |
| stripe_failure_kind | Enum | Optional | Read-only | Stripe adapter | Transient / Permanent |
| sync_attempt_count | Integer | Required | Read-only | System | Automatic + manual |
| last_sync_attempt_at | DateTime (UTC) | Optional | Read-only | System | Shown in audit |
| idempotency_key | String | Required | Read-only | System | Reused across retries |
| retried_by_user_id | UUID | Optional | Read-only | Auth | Audit |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | Retry sync | Platform | Rate limited |
| Backoffice Finance/Ops | Retry if granted | Platform | Rate limited |
| Support | View failure and reason | Authorized scope | No retry |

## Dependencies

- US-BIL-PRO-001 create and sync; US-BIL-PRO-007 and 011 for the surfaces.
- Stripe adapter with idempotency and object lookup.
- Executive Overview alerts (US-BO-EO-007).

## Risks / Compliance Considerations

- A retry without idempotency would create duplicate coupons and inconsistent discounts.
- Raw provider errors can contain identifiers; reasons must be sanitized.
- A silent failure would let Marketing publish a code that no one can redeem; the alert addresses this.

## Reflection / Impact Analysis

Failures between two systems are normal. Giving operators a safe retry turns a provider incident from an engineering ticket into a one-click recovery.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — builds on the existing sync state. |
| Negotiable | Yes — automatic retry policy is negotiable. |
| Valuable | Yes — restores campaigns without engineering. |
| Estimable | Yes. |
| Small | Yes. |
| Testable | Yes — failure can be simulated at the adapter. |

## Definition of Done

- Sync failed status, reason, and banner are shown on list and detail.
- Retry is implemented, idempotent, and guarded against concurrency.
- Status resolves correctly after success for Active, Scheduled, and Expired cases.
- Overview alert is raised and cleared.
- Retry and outcome are audited.
