# US-BIL-PRO-014 — Limit Total Redemptions with an Optional Usage Cap

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing / Create Promo Code · Checkout · Renewal |
| Story Split Context | Split story 14 of 16. New. Owns the optional platform-wide limit on successful redemptions of one promo code: configuration, enforcement, and display. The per-workspace one-time rule is separate and always on. |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin, Workspace billing user (affected at checkout) |
| Priority | P1 |
| Source Basis | Approved Create Promo Code screens (Redemption limit mode, Total redemption cap); Backoffice prototype wizard step 2. |
| Change vs baseline | Scope addition. The baseline listed a global usage cap as possible future scope (US-BIL-PRO-003 ALT 7). See OD-2. |

## Description

As an authorized Backoffice Promo Admin, I want to optionally cap the total number of times a promo code can be redeemed across all workspaces, so that a campaign cannot cost more than the budget agreed for it.

## Business Goal

Put a hard ceiling on the promotional cost of a campaign, independent of how widely the code is shared.

## Primary Path

1. In wizard step 2, under Redemption rules, the limit defaults to Unlimited.
2. Choose Total usage limit.
3. Enter the total redemption cap as a whole number.
4. The summary and the review step show the cap.
5. After creation, each finalized redemption counts toward the cap.
6. When finalized redemptions reach the cap, the promo stops accepting new redemptions.
7. The promo detail shows usage against the cap.

## Alternative Paths

- **ALT(1) — Unlimited:** No cap is stored; only the per-workspace rule and the validity window limit use.
- **ALT(2) — Invalid Cap:** Zero, negative, non-numeric, or decimal values block Continue.
- **ALT(3) — Switched Back to Unlimited:** The entered cap is discarded.
- **ALT(4) — Cap Reached at Checkout:** A workspace applying the code is told it is unavailable, without revealing the cap.
- **ALT(5) — Last Slot, Two Workspaces:** Two workspaces confirm at the same time with one slot left; exactly one obtains the reservation.
- **ALT(6) — Reservation Released:** A failed or abandoned payment returns its slot.
- **ALT(7) — Scheduled Renewal When Cap Is Reached:** A renewal promo scheduled earlier is not applied if the cap is reached by renewal time; the reason is recorded. Scheduling holds no slot.
- **ALT(8) — Cap Reached, Promo Still Active:** Status stays Active until `end_at`, but the detail shows usage at the cap and new redemptions are refused.
- **ALT(9) — Raising the Cap:** Out of scope for R1; create a new promo.

## Functional Requirements

- The system must offer a redemption limit choice of Unlimited or Total usage limit, defaulting to Unlimited.
- The system must require a whole number of 1 or more when Total usage limit is chosen.
- The system must store the cap on the promo, null meaning unlimited.
- The system must show the cap, or Unlimited, in the wizard summary, the review step, and the promo detail.
- The system must count only finalized successful redemptions toward the cap.
- The system must include active reservations when deciding whether a new reservation may be granted, so the cap cannot be exceeded by concurrent checkouts.
- The system must refuse a new reservation when finalized redemptions plus active reservations equal the cap.
- The system must release the slot when a reservation ends without a finalized redemption.
- The system must re-check the cap at billing confirmation and at renewal execution.
- The system must return the generic unavailable message when the cap is reached and must not disclose the cap or remaining count to workspaces.
- The system must show usage as "{used} of {cap}" on the promo detail.
- The system must state alongside the control that one use per workspace is always on.

## Nonfunctional Requirements

- Cap enforcement must be atomic under concurrent requests.
- The cap check must not add perceptible latency to checkout.
- Counters must be reconstructible from the redemption ledger.

## Validations & Limitations

- The cap counts redemptions, not discount value; a budget in currency is out of scope.
- Refunds and credit notes do not return a slot.
- The cap applies across all workspaces and all eligible items of the promo.
- Changing the cap after creation is out of scope for R1.
- A promo that reaches its cap is not given a separate status in R1.

## Acceptance Criteria

- **AC(1) — Default Unlimited:** Given a new wizard, When step 2 renders, Then Unlimited is selected and no cap field is shown.
- **AC(2) — Cap Field Shown:** Given Total usage limit is chosen, When step 2 renders, Then the cap field is shown and required.
- **AC(3) — Invalid Cap Blocked:** Given a cap of 0 or 2.5, When Continue is chosen, Then "Enter a whole number of 1 or more." is shown and the step does not advance.
- **AC(4) — Cap Stored and Shown:** Given a cap of 200, When the promo is created, Then its detail shows Total cap 200 redemptions and Successful uses "0 of 200".
- **AC(5) — Cap Enforced:** Given a cap of 3 and 3 finalized redemptions, When a fourth workspace applies the code, Then it is rejected as unavailable.
- **AC(6) — Concurrency:** Given a cap of 3, 2 finalized redemptions, and two workspaces confirming simultaneously, When reservations are requested, Then exactly one succeeds.
- **AC(7) — Failed Payment Returns the Slot:** Given the last slot is reserved and the payment fails, When another workspace applies the code afterwards, Then it can redeem.
- **AC(8) — Cap Not Disclosed:** Given the cap is reached, When a workspace applies the code, Then the message does not mention a limit or a count.
- **AC(9) — Renewal Respects the Cap:** Given a scheduled renewal promo and the cap is reached before renewal, When the renewal runs, Then no discount is applied and the reason CapReached is recorded.
- **AC(10) — Unlimited Stores No Cap:** Given the admin entered 50 and then chose Unlimited, When the promo is created, Then no cap is stored.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Field label | Total redemption cap |
| Field hint | Maximum successful redemptions across all workspaces. |
| Invalid cap | Enter a whole number of 1 or more. |
| Always-on rule | One per workspace is always on. It is keyed by workspace, not by user or email, and only a finalized invoice counts as a use. |
| Detail, no cap | Unlimited · No total cap |
| Detail, with cap | {cap} redemptions · {used} of {cap} total cap |
| Cap reached at checkout | This promo code is invalid or unavailable. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| redemption_limit_mode | Enum | Required | Editable at creation | Backoffice | UNLIMITED / TOTAL_CAP; UI only |
| total_usage_cap | Integer | Conditional | Editable at creation | Backoffice | ≥ 1; null when unlimited |
| successful_redemption_count | Integer | Required | Read-only | Billing ledger | Counts toward the cap |
| active_reservation_count | Integer | Required | Read-only | Reservation store | Counted when granting a slot |
| cap_reached | Boolean | Derived | Read-only | System | count ≥ cap |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | Set the cap at creation | Platform | Not editable after creation in R1 |
| Backoffice Finance/Ops | Same if granted | Platform | — |
| Support | View cap and usage | Authorized scope | Read-only |
| Workspace users | None | Own workspace | Never see the cap |

## Dependencies

- US-BIL-PRO-001 and 008 for configuration.
- US-BIL-PRO-003 and 004 for enforcement at reservation and renewal.
- US-BIL-PRO-006 and 011 for display.
- Atomic reservation store.

## Risks / Compliance Considerations

- A non-atomic counter would allow the cap to be exceeded under load.
- Customers who planned to use a code may find it exhausted; campaign terms should say that availability is limited.
- Disclosing the remaining count would invite gaming; it is kept internal.

## Reflection / Impact Analysis

The per-workspace rule limits depth; the cap limits breadth. Together they bound a campaign's cost. Because enforcement sits in the same atomic reservation as the one-time rule, the cap adds a counter, not a new mechanism.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — optional field plus one check in the reservation. |
| Negotiable | Yes — whether it is in R1 is OD-2. |
| Valuable | Yes — hard ceiling on campaign cost. |
| Estimable | Yes. |
| Small | Yes. |
| Testable | Yes — including a concurrency case. |

## Definition of Done

- Limit choice and cap field are implemented with validation.
- Cap is enforced atomically at reservation, confirmation, and renewal.
- Released reservations return their slot, verified by tests.
- Cap and usage are shown on the detail page.
- Workspaces never see the cap or remaining count.
