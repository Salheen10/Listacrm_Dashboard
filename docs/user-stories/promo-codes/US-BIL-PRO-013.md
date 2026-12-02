# US-BIL-PRO-013 — Warn When a Fixed Amount Meets or Exceeds an Eligible Item Price

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing / Create Promo Code |
| Story Split Context | Split story 13 of 16. New. Owns the creation-time warning when a fixed discount is at or above the catalogue price of a selected item. The capping of the applied discount at redemption is US-BIL-PRO-003 and 004. |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin |
| Priority | P1 |
| Source Basis | Product decision during prototype review; baseline rule "prevent a calculated discount from exceeding the eligible subtotal"; Backoffice prototype wizard steps 2 and 3. |
| Change vs baseline | New story. The baseline capped the discount at redemption but gave no warning at creation. |

## Description

As an authorized Backoffice Promo Admin, I want to be warned when the fixed amount I entered is as large as or larger than the price of a plan or add-on I selected, so that I do not create a hidden 100% discount by mistake.

## Business Goal

Prevent accidental revenue leakage from fixed-amount promos, without blocking configurations that are legitimate once quantity, billing period, or renewal add-ons are taken into account.

## Primary Path

1. In step 1, choose Fixed amount and enter a value, for example $100.
2. In step 2, select eligible items, for example Solo ($79) and Growth ($179).
3. The system compares the fixed amount with the catalogue price of each selected item.
4. Solo is marked with a warning state. A warning lists each affected item, the capped discount, and that the customer pays $0.00 for it.
5. The warning states that the code can still be created and why the cap may not apply to every invoice.
6. The admin either chooses Change amount to return to step 1, removes the item, or continues.
7. In step 3, the pre-flight checks include a warning entry naming the affected items. Create promo code stays enabled.

## Alternative Paths

- **ALT(1) — Every Selected Item Is Affected:** The warning also offers Use Full discount instead, which switches the mode to Full discount and clears the value.
- **ALT(2) — No Item Affected:** No warning is shown.
- **ALT(3) — Amount or Scope Changed:** The warning recalculates immediately and disappears when no item is affected.
- **ALT(4) — Percentage or Full Discount:** The warning never applies.
- **ALT(5) — Renewal Target:** The comparison uses the plan price as the smallest possible renewal. The wording says a workspace with no add-ons would pay $0.00.
- **ALT(6) — Exactly Equal:** A fixed amount equal to the price is treated as affected.
- **ALT(7) — Admin Proceeds:** The promo is created. At redemption the discount is capped at the actual eligible subtotal.
- **ALT(8) — Catalogue Price Changes Later:** The warning is a creation-time aid only; it is not re-evaluated after creation.

## Functional Requirements

- The system must compare the fixed amount with the current catalogue price of every selected eligible item whenever the amount or the scope changes. For an Annual only plan promo the annual price is used; otherwise the monthly price (US-BIL-PRO-016).
- The system must treat an item as affected when the fixed amount is greater than or equal to its price.
- The system must mark each affected item on the scope control with a non-colour indicator.
- The system must show a warning naming each affected item, its price, the capped discount, and the resulting amount payable.
- The system must state that creation is still allowed and that the cap is applied on the actual invoice line.
- The system must offer Change amount, and Use Full discount instead when every selected item is affected.
- The system must include a warning entry in the pre-flight checks on the review step.
- The system must not block Continue or Create because of this warning.
- The system must perform the same comparison server-side at submission and return it as a non-blocking warning.
- The system must record in the creation audit event that the promo was created with this warning.

## Nonfunctional Requirements

- The warning must update without a server round trip while editing.
- The warning must be announced to assistive technology.
- Prices used for the comparison must come from the catalogue.

## Validations & Limitations

- The comparison uses one unit at monthly list price. It does not know the quantity, billing interval, or contracted price of a future purchase, which is why it never blocks.
- The warning is evaluated at creation only.
- It applies to Fixed amount only.

## Acceptance Criteria

- **AC(1) — Affected Item Flagged:** Given a $100 fixed promo with Solo ($79) and Growth ($179) selected, When step 2 renders, Then Solo is flagged and Growth is not.
- **AC(2) — Warning Content:** Given the same configuration, When the warning is shown, Then it reads that Solo's discount is capped at $79.00 and the customer pays $0.00.
- **AC(3) — Creation Not Blocked:** Given the warning is shown, When the admin continues to review, Then a warning check names Solo and Create promo code is enabled.
- **AC(4) — Full Discount Shortcut:** Given a $100 fixed promo with only Solo selected, When the warning is shown, Then Use Full discount instead is offered; When chosen, Then the mode is Full discount and the warning is gone.
- **AC(5) — Shortcut Hidden When Mixed:** Given Solo and Growth are selected, When the warning is shown, Then Use Full discount instead is not offered.
- **AC(6) — Recalculates:** Given the warning is shown, When the amount is changed to $50, Then the warning and the flag disappear.
- **AC(7) — Other Modes Unaffected:** Given a 100% percentage promo on Solo, When step 2 renders, Then no warning is shown.
- **AC(8) — Equal Counts:** Given a $79 fixed promo with Solo selected, When step 2 renders, Then Solo is flagged.
- **AC(9) — Redemption Capped:** Given the $100 promo is redeemed on Solo, When the invoice is finalized, Then original = $79.00, discount = $79.00, final = $0.00.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Warning heading | The {amount} fixed discount is larger than {this price / these prices}. |
| Affected item, Plan or Add-on | {item} ({price}): discount is capped at {price} and the customer pays $0.00. |
| Affected item, Renewal | {item} ({price}): a workspace with no add-ons has a {price} renewal, so its discount is capped there and it pays $0.00. |
| Warning footer | You can still create the code. The cap is applied on the actual invoice line, so larger quantities, billing periods or renewals with add-ons may use the full amount. |
| Actions | Change amount · Use Full discount instead |
| Pre-flight warning | Fixed amount exceeds some prices — Capped, customer pays $0.00 on: {items}. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| discount_mode | Enum | Required | Editable | Form | Warning applies to FIXED_AMOUNT only |
| discount_value | Decimal | Required | Editable | Form | Compared in minor units |
| eligible_target_ids | Array<String> | Required | Editable | Form | Items compared |
| catalogue_price | Money | Required | Read-only | Catalogue | One unit, monthly list price |
| capped_item_ids | Array<String> | Derived | Read-only | System | Items where value ≥ price |
| all_capped | Boolean | Derived | Read-only | System | Enables the Full discount shortcut |
| created_with_cap_warning | Boolean | Required | Read-only | System | Stored on the creation audit event |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | Sees the warning; may proceed | Platform | Proceeding is audited |
| Backoffice Finance/Ops | Same if granted | Platform | — |
| Support | Not applicable | — | Cannot create |

## Dependencies

- US-BIL-PRO-001 and 008.
- Commercial catalogue prices.
- US-BIL-PRO-003 and 004 for capping at redemption.

## Risks / Compliance Considerations

- Blocking instead of warning would reject legitimate promos for multi-seat purchases, annual billing, and renewals with add-ons.
- A warning that is easy to ignore gives limited protection; recording that the admin proceeded makes the decision traceable.

## Reflection / Impact Analysis

Scope is chosen a step after the amount, so neither field alone can be validated. The warning appears at the first moment both are known and again at review.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — additive to the wizard. |
| Negotiable | Yes — warn versus block was decided as warn; wording is negotiable. |
| Valuable | Yes — prevents accidental full discounts. |
| Estimable | Yes. |
| Small | Yes. |
| Testable | Yes — numeric examples. |

## Definition of Done

- Warning, item flags, and both actions are implemented in step 2.
- Warning check appears in pre-flight and does not block creation.
- Server returns the same warning at submission.
- Creation audit records that the warning was present.
- Redemption capping is verified end to end.
