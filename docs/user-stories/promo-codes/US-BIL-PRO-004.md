# US-BIL-PRO-004 — Schedule and Apply a Promo Code to Renewal and Auto-Renew Billing

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Workspace Billing / Subscription Renewal |
| Story Split Context | Split story 4 of 16. Owns scheduling a Renewal promo against the next renewal, the expiry disclaimer, and charge-time revalidation and application. Purchase-time promos are US-BIL-PRO-003. |
| Primary Persona | Workspace Owner with an active subscription |
| Supporting Personas | Team Leader, Broker Admin, delegated billing admin |
| Priority | P0 |
| Source Basis | User requirement; subscription renewal model; User Story Structure master. |
| Change vs baseline | The eligible renewal subtotal is now defined: the whole pre-tax recurring renewal invoice. Renewal scope is selected by plan only. Usage cap and Stripe sync checks added at scheduling and at charge time. |

## Description

As a Workspace Owner with an active subscription, I want to apply a Renewal promo code even when Auto-Renew is enabled and understand whether it will still be valid on my next renewal date, so that I can make an informed billing decision and receive the discount only when the renewal actually qualifies.

## Business Goal

Support controlled renewal discounts without misleading the customer, especially where promo validity ends before the scheduled renewal date.

## Primary Path

1. Open Billing / Subscription details and review the next renewal date and auto-renew state.
2. Enter a Renewal promo code and choose Apply to renewal.
3. The system validates code existence, Renewal target type, status, Stripe sync, workspace one-time use, usage cap, and that the workspace's base plan is in the promo's eligible plans.
4. The system compares the promo `end_at` with the workspace `next_renewal_at`.
5. If the promo is valid through the expected renewal time, the system shows the projected renewal subtotal (base plan + active add-ons + extra seats), the projected discount, and the projected final amount, labelled as projected.
6. The system schedules the promo for the next eligible renewal without marking it redeemed.
7. Auto-Renew stays as it was.
8. At renewal execution, the system revalidates status, validity, workspace use, usage cap, plan eligibility, billing interval (US-BIL-PRO-016), and provider readiness.
9. If still eligible, the system creates the renewal invoice with the discount calculated on the actual renewal subtotal, using idempotency protection.
10. After the invoice and payment are finalized, the redemption is marked REDEEMED and the schedule is cleared.
11. Invoice evidence is stored and the discounted renewal appears in Billing History.

## Alternative Paths

- **ALT(1) — Promo Expires Before Renewal:** The code can be scheduled, but a clear disclaimer states it expires before the renewal and will not apply if expired when the renewal is processed. Nothing is reserved or promised.
- **ALT(2) — Auto-Renew Disabled:** The promo can still be scheduled if manual renewal is supported; use happens only when an eligible renewal runs inside validity.
- **ALT(3) — Renewal Date Changes:** Plan changes, billing-cycle changes, or payment recovery move `next_renewal_at`; the disclaimer is recomputed.
- **ALT(4) — Promo Deactivated After Scheduling:** The scheduled discount becomes ineligible and is not sent to Stripe.
- **ALT(5) — Promo Expires After Scheduling:** Scheduling does not extend validity; charge time decides.
- **ALT(6) — Workspace Uses the Promo Elsewhere First:** A prior successful redemption invalidates the scheduled application.
- **ALT(7) — Renewal Payment Failure:** Finalization follows the billing lifecycle; retries are tied to the same renewal attempt and never repeat the discount.
- **ALT(8) — Provider Outage at Renewal:** Normal subscription retry applies with idempotency; no duplicate invoice or redemption.
- **ALT(9) — Renewal Amount Changes:** If add-ons or seats change before renewal, the discount is recalculated on the actual subtotal and the invoice records actual values.
- **ALT(10) — Full Discount Renewal:** An invoice is still created with original amount, discount, and zero eligible balance.
- **ALT(11) — Plan Not Eligible:** The workspace's base plan is not in the promo's eligible plans; block regardless of its add-ons.
- **ALT(12) — Plan Changed Before Renewal:** If the workspace moves to a plan that is not eligible, the scheduled promo is not applied and the reason is recorded.
- **ALT(13) — Usage Cap Reached Before Renewal:** The scheduled promo is not applied and the reason is recorded; scheduling does not hold a cap slot.
- **ALT(14) — Fixed Amount Above the Renewal Subtotal:** The discount is capped at the subtotal; the renewal total is $0 and the applied amount is recorded.

## Functional Requirements

- The system must allow an eligible Renewal promo to be scheduled while Auto-Renew is enabled, and must not change Auto-Renew because of it.
- The system must determine Renewal eligibility from the workspace's base plan only.
- The system must define the eligible renewal subtotal as the full pre-tax recurring renewal invoice: base plan + all active add-ons + extra seats, at their effective prices and quantities at renewal time.
- The system must not allow add-ons to be included or excluded individually on a Renewal promo.
- The system must compare promo expiry with `next_renewal_at` and show a disclaimer when the promo expires first.
- The system must label the renewal preview as projected and revalidate at actual renewal execution.
- The system must not mark a scheduled promo REDEEMED before billing finalization.
- The system must apply the promo only to the next eligible renewal.
- The system must clear or invalidate the schedule after redemption, expiry, deactivation, plan ineligibility, cap exhaustion, or prior workspace use.
- The system must recalculate the discount on the actual renewal subtotal.
- The system must preserve idempotency across provider retries, payment retries, and webhook redelivery.
- The system must record why a scheduled promo was not applied.
- The system must allow the workspace to cancel a scheduled promo before renewal.

## Nonfunctional Requirements

- Renewal evaluation must be deterministic in UTC across billing-cycle changes.
- Customer-facing projections must be clearly labelled as projected until invoice finalization.
- Discount scheduling must not reduce subscription reliability.
- All renewal promo state transitions must be auditable.
- A provider outage must not create duplicate renewal charges or redemptions.

## Validations & Limitations

- Renewal promo scope is selected by base plan. The plan decides which workspaces qualify; it does not limit which recurring lines are discounted.
- One-time purchases, proration, and tax are excluded from the eligible renewal subtotal.
- A promo that expires before renewal is neither guaranteed nor reserved.
- The once-per-workspace rule and the usage cap are evaluated again at renewal execution.
- A scheduled promo does not count as usage until billing is finalized.
- A renewal promo does not override payment failure, grace period, or suspension rules.

## Acceptance Criteria

- **AC(1) — Auto-Renew Promo Scheduled:** Given an Active Renewal promo valid for the workspace's plan and Auto-Renew on, When the user schedules it, Then Auto-Renew stays on and the promo is recorded for the next renewal without being redeemed.
- **AC(2) — Expiry Disclaimer:** Given promo `end_at` is before `next_renewal_at`, When the user applies the code, Then the system states that it expires before the renewal and does not pre-consume the discount.
- **AC(3) — Charge-Time Revalidation:** Given a promo valid when scheduled, When the renewal runs, Then status, expiry, workspace use, cap, and plan eligibility are revalidated before the discount is sent to Stripe.
- **AC(4) — Expired Scheduled Promo Not Applied:** Given a scheduled promo expires before renewal, When the renewal runs, Then the invoice has no promo discount and the reason is recorded.
- **AC(5) — Renewal Date Change Recomputed:** Given `next_renewal_at` changes after scheduling, When billing details are recalculated, Then the disclaimer is recomputed against the new date.
- **AC(6) — Successful Renewal Consumes Once:** Given the renewal invoice is finalized with the promo, When reconciliation completes, Then the redemption is REDEEMED and the schedule is removed.
- **AC(7) — Failed Renewal Does Not Duplicate:** Given a provider timeout during a discounted renewal, When the job retries, Then no duplicate invoice or redemption is created.
- **AC(8) — Full Discount Invoice Preserved:** Given a Full discount Renewal promo, When renewal finalizes, Then an invoice exists with original amount, full discount, and a final eligible amount of zero.
- **AC(9) — Whole Invoice Discounted:** Given a 20% Renewal promo eligible for Solo and a Solo workspace renewing with IDX Core ($79 + $199), When the renewal invoice is created, Then original = $278.00, discount = $55.60, final = $222.40.
- **AC(10) — Plan Decides Eligibility:** Given the same promo and a Growth workspace, When renewal validation runs, Then the promo is rejected as ineligible regardless of its add-ons.
- **AC(11) — Actual Subtotal Used:** Given a preview of $278.00 and an add-on cancelled before renewal, When the renewal runs at $79.00, Then the 20% discount is $15.80 and the invoice records $79.00 / $15.80 / $63.20.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Renewal promo scheduled | Promo code {code} is scheduled for your next eligible renewal on {next_renewal_at}. |
| Expiry before renewal | This promo code expires on {end_at}, before your next renewal on {next_renewal_at}. The discount will not apply if the promo is expired when the renewal is processed. |
| Scheduled promo no longer eligible | Your scheduled promo code is no longer eligible for the upcoming renewal. |
| Renewal promo applied | Promo code {code} was applied to your renewal. You saved {discount_amount}. |
| Renewal amount updated | Your renewal total changed. The promo discount will be recalculated when the renewal is processed. |
| Plan not eligible | This promo code is not valid for your plan's renewal. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| renewal_promo_schedule_id | UUID | Required | Read-only | ListaCRM | Scheduled relationship |
| promo_code_id | UUID | Required | Read-only | Promo service | Promo |
| workspace_id | UUID | Required | Read-only | Tenant context | Workspace |
| subscription_id | String | Required | Read-only | Billing | Subscription |
| base_plan_id | String | Required | Read-only | Billing | Checked against eligible plans |
| next_renewal_at | DateTime (UTC) | Required | Read-only | Billing | Expected renewal |
| auto_renew_enabled | Boolean | Required | Read-only | Billing | Never changed by the promo |
| eligibility_at_schedule | Enum | Required | Read-only | System | Eligible / Warning / Ineligible |
| expiry_before_renewal_flag | Boolean | Required | Read-only | System | Drives the disclaimer |
| projected_original_amount | Money | Required | Read-only | Billing | Plan + add-ons + seats at schedule time |
| projected_discount_amount | Money | Required | Read-only | System | Projected |
| projected_final_amount | Money | Required | Read-only | System | Projected |
| scheduled_at / scheduled_by_user_id | DateTime / UUID | Required | Read-only | System / Auth | Audit |
| final_evaluation_at | DateTime | Optional | Read-only | System | Renewal-time check |
| final_outcome_reason | Enum | Optional | Read-only | System | Applied / Expired / Inactive / AlreadyUsed / PlanIneligible / CapReached / NotSynced |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Workspace billing owner | Schedule or cancel a renewal promo | Own workspace | One-time rule applies |
| Team Leader / Broker Admin | Same, with billing authority | Own workspace | — |
| Office Admin | Only if delegated | Authorized workspace | — |
| Backoffice Admin | No scheduling on behalf of a workspace | — | Views outcomes via reporting |

## Dependencies

- US-BIL-PRO-001, 002, and 014.
- Subscription and renewal engine with `next_renewal_at`.
- Stripe subscription invoicing and webhooks.
- US-BIL-PRO-005 for invoice evidence.

## Risks / Compliance Considerations

- A customer may believe a scheduled promo is guaranteed; the disclaimer and projected labels mitigate this.
- An undefined renewal subtotal would let different teams discount different lines; the definition above removes that ambiguity.
- Because the discount covers add-ons and seats, large workspaces receive larger absolute discounts on percentage promos; commercial owners must account for this when setting values.

## Reflection / Impact Analysis

Renewal promos are commitments about a future charge. Treating the schedule as intent and the renewal as the moment of truth keeps the system honest when dates, plans, and add-ons change in between.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — builds on the promo object and the renewal engine only. |
| Negotiable | Yes — disclaimer wording and placement are negotiable. |
| Valuable | Yes — enables retention offers. |
| Estimable | Yes — scheduling, disclaimer, and charge-time rules are explicit. |
| Small | Yes — excludes purchase-time promos and reporting. |
| Testable | Yes — date, plan, and amount scenarios have numeric examples. |

## Definition of Done

- Scheduling, cancellation, and charge-time revalidation are implemented.
- The renewal subtotal definition is implemented and covered by tests with add-ons and seats.
- The expiry disclaimer is shown and recomputed on renewal date change.
- Idempotent renewal invoicing is verified under retry.
- Non-application reasons are recorded and reportable.
