# US-BIL-PRO-016 — Limit Plan and Renewal Promos by Billing Interval (Monthly, Annual, or Both)

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing / Create Promo Code · Checkout · Renewal |
| Story Split Context | Split story 16 of 16. New. Owns the billing interval of a Plan or Renewal promo: configuration in the wizard, display, and enforcement at checkout and renewal. Add-on promos are not affected. |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin; Workspace billing user (affected at checkout and renewal) |
| Priority | P1 |
| Source Basis | Product request during prototype review; Backoffice prototype wizard step 2 and promo detail. |
| Change vs baseline | New story and a new promo field. The baseline did not distinguish monthly and annual plan billing. |

## Description

As an authorized Backoffice Promo Admin, I want to choose whether a plan promo applies to monthly plans, annual plans, or both, so that I can run offers aimed at one billing cycle — for example a discount only for customers who commit to a year.

## Business Goal

Let Commercial target promotions by billing commitment, such as pushing annual prepayment, without creating codes that leak into the other cycle.

## Primary Path

1. In the wizard, choose target type Plan or Renewal.
2. In step 2, before the eligible plans, the Billing interval control offers Monthly, Annual, and Both. Both is selected by default.
3. Choose an interval. A one-line explanation under the control states which subscriptions can use the code.
4. Select the eligible plans. The plan chips show the price for the chosen interval: per month, per year, or both.
5. The live preview and the example billing preview use the annual price when the promo is Annual only, and the monthly price otherwise.
6. The summary panel and the review step show the interval as Monthly only, Annual only, or Monthly and annual.
7. Create the promo. The interval is stored on the promo and sent with its Stripe configuration.
8. The promo detail shows the interval in Configuration.
9. At checkout or renewal, the promo is accepted only when the subscription's billing interval is covered.

## Alternative Paths

- **ALT(1) — Add-on Target:** No interval control is shown and no interval is stored.
- **ALT(2) — Target Changed to Add-on and Back:** The interval returns to the value chosen before, or Both if none.
- **ALT(3) — Interval Mismatch at Checkout:** A monthly-only code entered on an annual purchase, or the reverse, is rejected as not valid for this purchase.
- **ALT(4) — Interval Mismatch at Renewal:** A scheduled Renewal promo is not applied if the subscription renews on an interval the promo does not cover; the reason is recorded.
- **ALT(5) — Customer Switches Interval Before Renewal:** Eligibility is re-evaluated at renewal against the new interval.
- **ALT(6) — Percentage on Both:** The same percentage applies to each monthly invoice and to each annual invoice.
- **ALT(7) — Fixed Amount on Both or Annual:** The fixed amount comes off each eligible invoice line once. Annual subscribers therefore receive it once a year, monthly subscribers once a month, subject to the one-use-per-workspace rule.
- **ALT(8) — Fixed Amount Warning:** The fixed-amount warning (US-BIL-PRO-013) compares against the annual price for Annual only promos and against the monthly price for Monthly and Both.
- **ALT(9) — Draft Created Before This Story:** Resuming it defaults the interval to Both.
- **ALT(10) — Plan Without an Annual Price:** If a plan has no annual price in the catalogue, it cannot be selected on an Annual only promo.

## Functional Requirements

- The system must offer Monthly, Annual, and Both for Plan and Renewal targets, defaulting to Both.
- The system must place the billing interval control before the eligible plan selection, because plan prices depend on it.
- The system must not offer or store an interval for Add-on targets.
- The system must store `billing_interval` on the promo as MONTHLY, ANNUAL, or BOTH, or null for add-on promos.
- The system must show plan prices for the chosen interval on the plan chips, in the preview, and in the example billing preview.
- The system must explain the chosen interval under the control, including how a fixed amount applies to annual invoices.
- The system must show the interval in the wizard summary, the review step, and the promo detail as Monthly only, Annual only, or Monthly and annual.
- The system must reject the promo at checkout when the purchase's billing interval is not covered.
- The system must re-check the interval at renewal execution and record IntervalMismatch when it does not apply.
- The system must use the interval's price when comparing a fixed amount with plan prices.
- The system must lock the interval after the first successful redemption, like other economic fields.
- The system must include the interval in the redemption snapshot and in invoice evidence.

## Nonfunctional Requirements

- Interval prices must come from the versioned catalogue, never from values hardcoded in the page.
- Interval checks must not add perceptible latency to checkout or renewal.
- The control must be keyboard operable and expose the selected option to assistive technology.

## Validations & Limitations

- The interval filters which subscriptions qualify; it does not change how the discount is calculated.
- Interval options are monthly and annual only; other cycles (quarterly, multi-year) are out of scope.
- Stripe representation: the restriction must be enforced by ListaCRM at validation; whether Stripe also restricts by price ID is an implementation choice for Engineering.
- The prototype uses mock annual prices of 10 × the monthly price.

## Acceptance Criteria

- **AC(1) — Default Both, Shown First:** Given a Plan target, When step 2 renders, Then Billing interval appears above the plan chips with Both selected.
- **AC(2) — Hidden for Add-ons:** Given an Add-on target, When step 2 renders, Then no Billing interval control is shown and the summary has no interval row.
- **AC(3) — Annual Prices Shown:** Given Annual is selected, When step 2 renders, Then the Growth chip reads $1,790.00/yr and the preview line reads "Growth (annual) $1,790.00".
- **AC(4) — Both Prices Shown:** Given Both is selected, When step 2 renders, Then the Solo chip reads "$79.00/mo · $790.00/yr".
- **AC(5) — Summary and Review:** Given Annual is selected, When the summary and review are viewed, Then both show Billing interval: Annual only.
- **AC(6) — Warning Uses the Interval Price:** Given a $100 fixed promo with Solo selected, When the interval is Monthly, Then Solo is flagged; When it is Annual ($790), Then Solo is not flagged.
- **AC(7) — Checkout Mismatch:** Given a Monthly only promo, When a workspace applies it to an annual Growth purchase, Then it is rejected with "This promo code is not valid for this purchase."
- **AC(8) — Renewal Mismatch:** Given a scheduled Annual only Renewal promo and a workspace that renews monthly, When the renewal runs, Then no discount is applied and IntervalMismatch is recorded.
- **AC(9) — Detail Shows Interval:** Given a promo created as Monthly only, When its detail opens, Then Configuration shows Billing interval: Monthly only.
- **AC(10) — Fixed Amount on Annual:** Given a $100 fixed Annual only promo on Growth, When an annual Growth invoice of $1,790.00 is finalized, Then the discount is $100.00 and the final amount is $1,690.00.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Control label | Billing interval · Monthly · Annual · Both |
| Hint, Monthly | Only purchases of plans billed monthly can use the code. (Renewal: Only renewals of plans billed monthly can use the code.) |
| Hint, Annual | Only purchases of plans billed annually can use the code. (Renewal: Only renewals of plans billed annually can use the code.) |
| Hint, Both | Monthly and annual purchases can both use the code. (Renewal: Monthly and annual renewals can both use the code.) |
| Hint addition, fixed amount on Annual or Both | A fixed amount comes off each invoice, so annual subscribers get it once a year. |
| Summary, review, detail | Billing interval: Monthly only / Annual only / Monthly and annual |
| Checkout mismatch | This promo code is not valid for this purchase. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| billing_interval | Enum MONTHLY / ANNUAL / BOTH | Conditional | Locked after first redemption | Backoffice | Required for PLAN and RENEWAL; null for ADD_ON |
| plan_monthly_price | Money | Required | Read-only | Catalogue | Shown and compared for Monthly and Both |
| plan_annual_price | Money | Conditional | Read-only | Catalogue | Shown and compared for Annual |
| subscription_billing_interval | Enum MONTHLY / ANNUAL | Required | Read-only | Billing | Checked at checkout and renewal |
| redemption.billing_interval | Enum | Required | Read-only | Redemption snapshot | Interval of the redeemed invoice |
| final_outcome_reason | Enum | Optional | Read-only | Renewal | Adds IntervalMismatch |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | Set the interval at creation | Platform | Locked after first redemption |
| Backoffice Finance/Ops | Same if granted | Platform | — |
| Support | View the interval | Authorized scope | Read-only |
| Workspace users | Affected at checkout and renewal | Own workspace | Cannot see or change the setting |

## Dependencies

- US-BIL-PRO-001 and 008 for configuration; US-BIL-PRO-003 and 004 for enforcement; US-BIL-PRO-011 for display; US-BIL-PRO-013 for the warning.
- Versioned catalogue with monthly and annual plan prices.
- Subscription billing interval available at checkout and renewal.

## Risks / Compliance Considerations

- Without enforcement at renewal, a monthly-only retention offer could leak into annual renewals at ten times the value.
- Fixed amounts on annual plans are a much smaller share of the invoice than on monthly plans; commercial owners should set values with the interval in mind.

## Reflection / Impact Analysis

Billing interval is a targeting rule, not a pricing rule. Keeping it separate from discount mode and value means the existing calculation, capping, and evidence stories stay unchanged; they only need the interval passed through.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — one field with defined enforcement points. |
| Negotiable | Yes — default value and whether add-ons get an interval later. |
| Valuable | Yes — enables annual-commitment offers. |
| Estimable | Yes. |
| Small | Yes. |
| Testable | Yes — numeric examples for display, warning, and enforcement. |

## Definition of Done

- Interval control, default, and hints are implemented for Plan and Renewal targets only.
- Chips, preview, summary, review, and detail show the interval correctly.
- Checkout and renewal enforce the interval, verified by tests for each mismatch.
- Fixed-amount warning uses the interval's price.
- Interval is stored on the promo, locked after first redemption, and included in redemption and invoice snapshots.
