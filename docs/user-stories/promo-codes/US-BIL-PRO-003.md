# US-BIL-PRO-003 — Validate and Apply a Promo Code to an Eligible Plan or Add-on Purchase

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Pricing / Plans & Add-ons / Checkout |
| Story Split Context | Split story 3 of 16. Owns workspace-side validation and the immediate purchase discount for Plan and Add-on targets. Renewal behaviour is US-BIL-PRO-004; invoice evidence is 005. |
| Primary Persona | Workspace Owner / authorized billing user |
| Supporting Personas | Solo Agent, Team Leader, Broker Admin, delegated billing admin |
| Priority | P0 |
| Source Basis | User requirement; PRD Pricing/Plans ownership and add-on management; BRD billing formula and add-on activation; User Story Structure master. |
| Change vs baseline | Fixed amount is applied once per eligible line (not per unit) and capped; applied amount is stored separately from the nominal amount; usage cap check added; Stripe sync status must be Synced; seat-discount exclusion replaced by OD-1. |

## Description

As a Workspace Owner or authorized billing user, I want to enter an eligible promo code during a Plan or Add-on purchase and see the price before and after discount before confirming payment, so that I understand the exact commercial benefit and complete the purchase with transparent pricing.

## Business Goal

Turn promo codes into a trustworthy purchase experience with one-time-per-workspace enforcement, exact discount math, and no duplicate redemption under retries or concurrent checkout.

## Primary Path

1. Open an eligible Plan purchase or upgrade, or an Add-on purchase.
2. Review the pre-discount price and billing context.
3. Enter a promo code and choose Apply.
4. The system resolves the workspace and billing actor server-side.
5. The system validates code existence, status Active, Stripe sync Synced, target type, eligible product, billing interval (US-BIL-PRO-016), workspace one-time use, and the total usage cap.
6. The system calculates the eligible subtotal, the applied discount, and the final payable amount.
7. The checkout shows original amount, promo code, discount, and final amount before confirmation.
8. On confirmation the system revalidates the promo, then atomically reserves the Workspace + Promo redemption.
9. The system submits the purchase to Stripe with the promo and an idempotency key.
10. When the invoice and payment are finalized, the redemption is marked REDEEMED and the financial snapshot is stored.
11. The purchased Plan or Add-on is activated under existing billing rules.
12. If checkout is abandoned or payment definitively fails, the reservation is released.

## Alternative Paths

- **ALT(1) — Invalid Code:** No promo exists for the normalized code; show a generic invalid result without revealing other promos.
- **ALT(2) — Not Yet Active:** Now is before `start_at`; block and show the activation date.
- **ALT(3) — Expired Code:** Now is after `end_at`; block.
- **ALT(4) — Wrong Target Type:** A Plan code on an Add-on purchase, or the reverse, or a Renewal code at checkout; block with an eligibility message.
- **ALT(5) — Ineligible Product:** The product is not in `eligible_target_ids`; block.
- **ALT(6) — Already Used by Workspace:** The workspace has a REDEEMED record for this promo; block for every user of the workspace.
- **ALT(7) — Used by Another Workspace:** Another workspace may use the same code, subject to the usage cap.
- **ALT(8) — Concurrent Checkout:** Two sessions of one workspace submit the same promo; only one reservation succeeds.
- **ALT(9) — Payment Failure:** The promo is not marked REDEEMED and the reservation is released once the failure is final.
- **ALT(10) — Payment Timeout / Unknown Result:** The reservation is held and reconciled before another attempt is allowed.
- **ALT(11) — Full Discount:** The eligible subtotal is $0; an invoice is still created as evidence.
- **ALT(12) — Promo Changed Before Confirmation:** If the promo becomes inactive, expired, or capped between preview and payment, the system blocks or recalculates; it never relies on the earlier preview.
- **ALT(13) — Auto-Renew Enabled:** Auto-renew does not prevent a Plan or Add-on promo on the current transaction; future renewals are unaffected.
- **ALT(14) — Fixed Amount Above the Line Subtotal:** The discount is capped at the eligible line subtotal; the customer pays $0 for that line and the invoice records the applied amount.
- **ALT(15) — Quantity Greater Than One:** A fixed amount is applied once to the eligible line (unit price × quantity), not once per unit. A percentage applies to the whole line.
- **ALT(16) — Usage Cap Reached:** The promo has reached its total usage cap; block with an unavailable message (US-BIL-PRO-014).
- **ALT(17) — Promo Not Synced:** Stripe sync status is not Synced; treat as unavailable.

## Functional Requirements

- The system must validate eligibility server-side at Apply and again immediately before billing confirmation.
- The system must enforce one successful redemption per workspace per promo, keyed by `workspace_id`.
- The system must show original eligible amount, discount, and final amount before payment confirmation.
- The system must calculate discounts against eligible line items only: the base plan line for PLAN, the selected add-on line for ADD_ON.
- The system must apply a FIXED_AMOUNT once per eligible invoice line; quantity must not multiply it.
- The system must cap the applied discount at the eligible line subtotal and never produce a negative subtotal.
- The system must persist the applied discount amount, distinct from the promo's nominal value.
- The system must prevent promo stacking on the same transaction.
- The system must reserve the redemption atomically before provider submission.
- The system must use idempotency for Stripe payment and invoice creation and for redemption finalization.
- The system must mark redemption successful only after the billing outcome is finalized.
- The system must release a reservation after a definitive failed or abandoned checkout, per the reservation timeout policy.
- The system must store the exact economic snapshot used for the redemption.
- The system must store, with the redemption, the acting user's display name and email and the workspace's base plan at that moment.
- The system must record failed and abandoned attempts with a reason, without counting them as usage.
- The system must reject a promo whose Stripe sync status is not Synced.
- The system must enforce the total usage cap atomically with the reservation.

## Nonfunctional Requirements

- Eligibility response must be fast enough for interactive checkout and must not depend on MLS/IDX.
- Redemption must be concurrency-safe across sessions and API retries.
- Billing math must use money-safe arithmetic in minor units.
- All attempts must be auditable without storing card data.
- Checkout must remain recoverable after a transient Stripe failure.
- Error messages must be typed and customer-safe.

## Validations & Limitations

- One-time rule: one successful redemption of the same promo per workspace.
- Validation alone never consumes the code or a cap slot.
- One promo code per invoice.
- A Plan promo does not discount add-on lines; an Add-on promo does not discount the base plan line.
- Extra Seat as an Add-on target is subject to OD-1. If allowed, the per-line rule in ALT(15) applies.
- Discount is calculated on the eligible pre-tax subtotal; taxes and fees follow configured Stripe behaviour.
- CRM access is never changed because promo validation fails.

## Acceptance Criteria

- **AC(1) — Eligible Plan Promo Applied:** Given an Active Plan promo valid for the selected plan and unused by the workspace, When the user applies it and completes payment, Then the invoice carries the discount exactly once and the redemption is REDEEMED.
- **AC(2) — Eligible Add-on Promo Applied:** Given an Active Add-on promo for the selected add-on, When applied, Then only the add-on amount is discounted and the final amount is shown before confirmation.
- **AC(3) — One-Time Workspace Rule:** Given the workspace already redeemed the promo, When any of its users enters the code, Then redemption is blocked before any Stripe charge.
- **AC(4) — Preview Does Not Consume:** Given a workspace validated a promo and left checkout, When it returns while the promo is valid, Then it can validate again.
- **AC(5) — Concurrent Double Use Prevented:** Given two sessions of one workspace submit the same promo, When reservation is attempted, Then exactly one succeeds.
- **AC(6) — Expired Between Preview and Pay:** Given a promo valid at preview that expires before confirmation, When payment is confirmed, Then the expired discount is not sent to Stripe.
- **AC(7) — Payment Failure Does Not Consume:** Given a reserved promo, When Stripe returns a definitive failure, Then the redemption is not REDEEMED, the reservation is released, and the attempt is recorded as failed.
- **AC(8) — Uncertain Provider Result Reconciled:** Given a Stripe timeout after submission, When the user retries, Then the original idempotent transaction is reconciled before any second billing effect.
- **AC(9) — Full Discount Transparent:** Given an eligible Full discount promo, When checkout is calculated, Then original amount, full discount, and a final eligible amount of zero are shown.
- **AC(10) — Fixed Amount Per Line:** Given a $20 fixed promo on Extra Seat and a purchase of 3 seats at $35, When the invoice is calculated, Then original = $105.00, discount = $20.00, final = $85.00.
- **AC(11) — Fixed Amount Capped:** Given a $100 fixed promo and a Solo plan at $79, When the invoice is finalized, Then original = $79.00, discount = $79.00, final = $0.00, and the stored applied discount is $79.00.
- **AC(12) — Not Synced Is Unavailable:** Given a promo with Stripe sync Failed, When a workspace applies the code, Then it is rejected as unavailable.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Promo applied | Promo code {code} applied. You saved {discount_amount}. |
| Invalid, not synced, or cap reached | This promo code is invalid or unavailable. |
| Not active yet | This promo code becomes valid on {start_at}. |
| Expired promo | This promo code has expired. |
| Wrong purchase type or product | This promo code is not valid for this purchase. |
| Already used | This workspace has already used this promo code. |
| Payment failed | Payment was not completed. The promo code has not been consumed. |
| Promo changed before payment | The promo code is no longer eligible. Review the updated total before continuing. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| redemption_id | UUID | Required | Read-only | ListaCRM | Redemption record |
| promo_code_id | UUID | Required | Read-only | Promo service | Referenced promo |
| workspace_id | UUID | Required | Read-only | Tenant context | One-time key |
| actor_user_id | UUID | Required | Read-only | Auth | Who applied |
| actor_display_name / actor_email | String | Required | Read-only | Auth snapshot | Stored at redemption for Backoffice reporting (US-BIL-PRO-015) |
| workspace_plan_at_redemption | String | Required | Read-only | Billing snapshot | Workspace base plan when redeemed |
| billing_context_type | Enum PLAN / ADD_ON | Required | Read-only | Checkout | Current transaction |
| eligible_target_id | String | Required | Read-only | Catalogue | Selected product |
| quantity | Integer | Required | Read-only | Checkout | Does not multiply a fixed amount |
| redemption_status | Enum | Required | Read-only | System | VALIDATED / RESERVED / REDEEMED / RELEASED / FAILED |
| failure_reason | Enum/String | Optional | Read-only | System | For FAILED and RELEASED attempts |
| original_amount | Money | Required | Read-only | Billing | Eligible line subtotal before discount |
| nominal_discount_amount | Money | Required | Read-only | Promo | Value before capping |
| discount_amount | Money | Required | Read-only | Billing | Applied discount, ≤ original_amount |
| final_amount | Money | Required | Read-only | Billing | original − discount |
| currency | ISO currency | Required | Read-only | Billing | USD in R1 |
| stripe_invoice_ref / stripe_payment_ref | String | Conditional | Read-only | Stripe | Provider references |
| idempotency_key | String | Required | Read-only | System | Duplicate prevention |
| reserved_at / redeemed_at | DateTime | Conditional | Read-only | System | Concurrency and success time |
| promo_snapshot_json | Object | Required | Read-only | System | Economic terms at redemption |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Workspace Owner / Solo Agent | Apply promo to own workspace billing | Own workspace | Subject to billing permission |
| Team Leader / Broker Admin | Apply if they hold billing authority | Own workspace | Same one-time rule |
| Office Admin | Apply only if delegated | Authorized workspace scope | — |
| Backoffice Admin | No redemption on behalf of a workspace | — | Views attempts through US-BIL-PRO-006 |

## Dependencies

- US-BIL-PRO-001, 002, and 014.
- Existing Plan and Add-on checkout and Stripe billing flow.
- Invoice and payment status reconciliation.
- Reservation store with atomic uniqueness on (workspace_id, promo_code_id).

## Risks / Compliance Considerations

- Race conditions could double-apply a discount without atomic reservation.
- Per-unit interpretation of a fixed amount would multiply promotional cost with quantity.
- Displaying a preview that differs from the finalized invoice erodes trust; revalidation at confirmation prevents it.
- Reporting the nominal instead of the applied discount would overstate promotional spend.

## Reflection / Impact Analysis

The reservation-then-finalize model separates intent from consumption, so retries, failures, and abandoned checkouts cannot burn a workspace's one-time eligibility or a cap slot.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — testable against a created promo without renewal or reporting. |
| Negotiable | Yes — checkout presentation is negotiable. |
| Valuable | Yes — delivers the customer-facing benefit. |
| Estimable | Yes — rules, states, and failure paths are explicit. |
| Small | Yes — excludes renewal, invoice display, and analytics. |
| Testable | Yes — each rule has a numeric acceptance example. |

## Definition of Done

- Apply and confirm validation are implemented server-side.
- Reservation is atomic and idempotent, verified by a concurrency test.
- Per-line fixed-amount and capping rules are covered by automated tests.
- Failed and abandoned attempts are recorded and excluded from usage.
- Checkout shows original, discount, and final amounts before payment.
- No CRM, IDX, or MLS behaviour changes on promo failure.
