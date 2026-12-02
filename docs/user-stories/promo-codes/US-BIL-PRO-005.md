# US-BIL-PRO-005 — Show Promo Code Discount Evidence on Invoices and Workspace Billing History

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Invoices / Billing History / Workspace Billing |
| Story Split Context | Split story 5 of 16. Owns immutable invoice-level and workspace-level visibility of applied promo discounts. Excludes promo creation and analytics aggregation. |
| Primary Persona | Workspace billing owner / authorized billing viewer |
| Supporting Personas | Solo Agent, Team Leader, Broker Admin, Office Admin if delegated, Backoffice Support/Finance |
| Priority | P0 |
| Source Basis | User requirement; PRD Billing Record; BRD Billing & Management; User Story Structure master. |
| Change vs baseline | The invoice shows the applied discount (after capping), names the discounted lines, and uses the customer-facing label. Renewal invoices show the discount against the whole renewal subtotal. |

## Description

As an authorized workspace billing user, I want every discounted invoice to clearly show the promo code and the amount saved, and I want the discounted invoice to be identifiable in Billing History, so that I can reconcile charges and prove why the amount differs from the standard price.

## Business Goal

Make discounts financially transparent, supportable, and auditable across invoice detail, downloaded invoice data, and Workspace Billing History.

## Primary Path

1. Complete a purchase or renewal with an eligible promo code.
2. The corresponding Stripe invoice is finalized.
3. The system stores an immutable snapshot: promo code, customer-facing label, discounted lines, original eligible amount, applied discount, and final amount.
4. The invoice appears in Workspace Billing History.
5. The row carries a Promo applied indicator.
6. Invoice detail shows the promo code and label, the discount mode and value, the lines the discount was applied to, original amount, discount amount, final amount, and invoice and payment status.
7. The same evidence is available to authorized Backoffice billing and support views.
8. The evidence stays unchanged if the promo is later deactivated or expires.

## Alternative Paths

- **ALT(1) — No Promo Used:** The invoice shows the normal amount and no indicator.
- **ALT(2) — Full Discount:** The invoice exists and shows original amount, promo code, a discount equal to the eligible amount, and a final eligible amount of zero.
- **ALT(3) — Partial Payment or Payment Failure:** Invoice status follows the billing lifecycle; promo evidence stays tied to the finalized invoice.
- **ALT(4) — Provider Invoice Updated:** If Stripe finalization changes totals, the snapshot is reconciled to the finalized provider invoice, not to a stale preview.
- **ALT(5) — Promo Later Deactivated or Expired:** The historical invoice still shows the promo snapshot.
- **ALT(6) — Unauthorized Viewer:** Users without billing-history permission cannot see invoice financial details.
- **ALT(7) — Currency Rounding:** Displayed values use the currency's billing precision and equal the finalized values.
- **ALT(8) — Invoice Sync Delay:** The invoice may show Processing but never a guessed discount.
- **ALT(9) — Fixed Amount Capped:** The invoice shows the applied discount (for example $79.00), not the promo's nominal value ($100.00).
- **ALT(10) — Renewal Promo:** The invoice shows the discount against the renewal subtotal covering the base plan, add-ons, and extra seats.

## Functional Requirements

- The system must mark every successfully discounted invoice with a Promo applied indicator in Workspace Billing History.
- The system must display the promo code and its customer-facing label on the invoice detail.
- The system must display original amount, discount amount, and final amount on discounted invoices.
- The system must display the applied discount amount, not the nominal promo value, when the two differ.
- The system must identify which invoice lines the discount was applied to.
- The system must preserve the exact promo and economic snapshot used for that invoice.
- The system must not recalculate historical invoices from the live promo configuration.
- The system must reconcile invoice values with Stripe finalized values.
- The system must keep full-discount invoices as real invoice records.
- The system must enforce billing-history access permissions server-side.
- The system must expose the same evidence to authorized Backoffice Finance and Support views.
- The system must include promo evidence in invoice export or download where line-item detail is supported.

## Nonfunctional Requirements

- Invoice evidence must be immutable after finalization except through traceable reconciliation events.
- Amounts must use money-safe formatting and provider currency precision.
- Billing History must remain performant with the promo indicator.
- Payment credentials must never appear in invoice promo evidence.
- Invoice and audit data must support support-case traceability.

## Validations & Limitations

- Promo applied is shown only when the finalized invoice contains a successful promo discount.
- Previewed but unused promo codes never appear on invoices.
- Invoice evidence survives promo expiry and deactivation.
- Discount amount equals original eligible amount minus final eligible amount, subject to documented tax and fee treatment.
- Billing History visibility follows existing owner and admin permissions.

## Acceptance Criteria

- **AC(1) — Discounted Invoice Labelled:** Given an invoice finalized with a promo discount, When the user opens Billing History, Then that invoice is marked Promo applied.
- **AC(2) — Invoice Shows Before and After:** Given a discounted invoice, When its detail loads, Then original amount, promo code, discount amount, and final amount are shown.
- **AC(3) — Historical Snapshot Immutable:** Given a promo used on an older invoice is later deactivated, When the invoice is viewed, Then its promo and discount values are unchanged.
- **AC(4) — No False Indicator:** Given a promo was entered but not successfully used, When the invoice is finalized without discount, Then Promo applied is not shown.
- **AC(5) — Full Discount Invoice Exists:** Given a full-discount purchase or renewal, When Billing History is viewed, Then a record exists with original amount, full discount, and a final eligible amount of zero.
- **AC(6) — Unauthorized Billing View Blocked:** Given a user without billing-history permission, When invoice details are requested, Then access is denied without exposing financial data.
- **AC(7) — Stripe Final Amount Reconciled:** Given the preview differed from Stripe finalized totals, When reconciliation completes, Then the finalized values are shown and the reconciliation event is recorded.
- **AC(8) — Applied Amount Shown:** Given a $100 fixed promo redeemed on a $79 Solo plan, When the invoice is opened, Then it shows original $79.00, discount $79.00, final $0.00.
- **AC(9) — Renewal Lines Identified:** Given a 20% Renewal promo on a $79 plan with a $199 add-on, When the invoice is opened, Then it shows the discount of $55.60 applied to the $278.00 renewal subtotal.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Discounted invoice | Promo code {code} saved {discount_amount} on invoice {invoice_number}. |
| Invoice processing | Your invoice is still being finalized. Discount details will appear when billing is confirmed. |
| Invoice access denied | You do not have permission to view this billing record. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| invoice_id | String | Required | Read-only | Billing | Invoice identifier |
| invoice_number | String | Required | Read-only | Stripe | Customer-visible number |
| workspace_id | UUID | Required | Read-only | Tenant context | Owner of the invoice |
| promo_applied | Boolean | Required | Read-only | System | Drives the indicator |
| promo_code | String | Conditional | Read-only | Snapshot | Code at redemption |
| promo_customer_label | String | Conditional | Read-only | Snapshot | Label at redemption |
| discount_mode / discount_value | Enum / Decimal | Conditional | Read-only | Snapshot | Terms at redemption |
| discounted_line_refs | Array<String> | Conditional | Read-only | Billing | Lines the discount applied to |
| original_amount | Money | Conditional | Read-only | Billing | Eligible subtotal before discount |
| discount_amount | Money | Conditional | Read-only | Billing | Applied discount |
| final_amount | Money | Conditional | Read-only | Billing | After discount |
| currency | ISO currency | Required | Read-only | Billing | USD in R1 |
| invoice_status / payment_status | Enum | Required | Read-only | Stripe | Billing lifecycle |
| redemption_id | UUID | Conditional | Read-only | ListaCRM | Link to the redemption |
| finalized_at | DateTime | Conditional | Read-only | Stripe | Snapshot freeze point |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Workspace billing owner | View discounted invoices | Own workspace | Billing-history permission |
| Team Leader / Broker Admin | View if they hold billing access | Own workspace | — |
| Office Admin | View only if delegated | Authorized workspace | — |
| Backoffice Finance / Support | View the same evidence | Platform, authorized | Read-only; no payment credentials |

## Dependencies

- US-BIL-PRO-003 and 004 redemption finalization.
- Stripe invoice finalization webhooks and reconciliation.
- Existing Billing History and invoice detail surfaces.
- Invoice export, where it supports line items.

## Risks / Compliance Considerations

- Recomputing invoices from live promo configuration would falsify history.
- Showing the nominal instead of the applied discount would not reconcile with the amount charged.
- A delayed webhook must not surface a guessed discount.

## Reflection / Impact Analysis

The invoice is the customer's proof. Freezing the promo terms and amounts at finalization means later lifecycle changes never rewrite what the customer was charged.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — consumes finalized redemptions only. |
| Negotiable | Yes — indicator styling and placement are negotiable. |
| Valuable | Yes — transparency and fewer billing disputes. |
| Estimable | Yes — fields and surfaces are defined. |
| Small | Yes — excludes creation and analytics. |
| Testable | Yes — amounts and visibility rules are verifiable. |

## Definition of Done

- Promo applied indicator is shown in Billing History.
- Invoice detail shows code, label, lines, and the three amounts.
- Snapshots are immutable and reconciled to Stripe finalized values.
- Full-discount and capped fixed-amount invoices are covered by tests.
- Backoffice Finance and Support can view the same evidence.
- Access control is enforced server-side.
