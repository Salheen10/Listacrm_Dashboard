# US-BIL-PRO-006 — Track Promo Code Redemption Usage, Workspace Details, and Total Discount in Backoffice

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Promo Reporting & Audit |
| Story Split Context | Split story 6 of 16. Owns the usage figures and the redemption drill-down shown on the promo list and detail pages. It consumes finalized redemption and invoice evidence and does not own billing calculation. The list itself is US-BIL-PRO-007; the detail page shell is 011. |
| Primary Persona | Authorized Backoffice Promo Admin / Finance/Ops |
| Supporting Personas | Support, Product/Commercial leadership (read-only as granted) |
| Priority | P1 |
| Source Basis | User requirement; ListaCRM auditability and billing-management principles; User Story Structure master; Backoffice prototype `/promo-codes` and `/promo-codes/:id`. |
| Change vs baseline | Summary tiles defined (uses, total discount, billed after discount, failed attempts); platform totals on the list; failed attempts shown with a reason; discount totals use the applied amount; usage shown against the cap. |

## Description

As an authorized Backoffice Admin, I want to see how many times each promo code was used, which workspaces used it, the amount before and after discount for each redemption, and the total discount granted, so that I can control promotional spend, investigate billing issues, and evaluate commercial performance.

## Business Goal

Give a defensible operational and commercial view of promo usage without manual Stripe-console investigation or spreadsheet reconciliation.

## Primary Path

1. Open Backoffice > Billing > Promo Codes.
2. Review platform totals: Active codes, Scheduled codes, Successful redemptions, Total discount granted.
3. Review each promo's successful usage count and total discount in the list.
4. Open a promo code.
5. Review its summary: Successful uses (against the cap, if any), Total discount, Billed after discount with the original total, and Failed attempts.
6. Review the redemptions table: workspace name, ID and plan, the admin who redeemed (name and email), purchase and invoice reference, original amount, discount amount, final amount, redemption date and time in UTC, and billing status, with a totals row.
7. Review failed and abandoned attempts listed separately with workspace, reason, and time.
8. Open the linked workspace billing context or invoice, if permitted.
9. Export the report, if Backoffice reporting export is enabled.

## Alternative Paths

- **ALT(1) — No Redemptions:** Show zero uses, a total discount of $0.00, and an explicit empty message instead of an empty table.
- **ALT(2) — Failed Attempts Exist:** They are visible in their own section and excluded from usage count, discount totals, and the cap.
- **ALT(3) — Full Discount Usage:** Total discount includes the entire eligible original amount.
- **ALT(4) — Refund or Credit Note:** Shown as a separate billing adjustment; the original redemption stays recorded. Net promotional cost is a separate derived metric if required.
- **ALT(5) — Workspace Renamed:** The redemption keeps `workspace_id`; the current display name is shown.
- **ALT(6) — Promo Inactive or Expired:** Usage and totals remain reportable.
- **ALT(7) — Unauthorized Backoffice User:** Analytics access is denied server-side.
- **ALT(8) — Large Dataset:** Redemptions are paginated and aggregated server-side.
- **ALT(9) — Currency Mix:** Totals are grouped by currency; unlike currencies are never summed.
- **ALT(10) — Fixed Amount Capped:** Totals use the applied discount, not the promo's nominal value.
- **ALT(11) — No Failed Attempts:** The failed attempts section is hidden and the tile shows 0.

## Functional Requirements

- The system must show successful redemption count and total discount per promo code in the list.
- The system must show platform totals for Active codes, Scheduled codes, Successful redemptions, and Total discount granted.
- The system must show, per promo, Successful uses, Total discount, Billed after discount with the original total, and Failed attempts.
- The system must show usage against the total usage cap when one is set.
- The system must list each successful redemption with workspace identity and plan at redemption, the redeeming admin's name and email, invoice reference, purchase type and item, original amount, discount amount, final amount, UTC timestamp, and billing status.
- The system must show a totals row that equals the sum of the listed redemptions.
- The system must calculate usage and totals from finalized redemptions only.
- The system must use the applied discount amount in every total.
- The system must list failed and abandoned attempts separately with a reason and timestamp, and exclude them from usage and totals.
- The system must group monetary totals by currency.
- The system must link redemptions to invoice and workspace identifiers for authorized investigation.
- The system must keep reporting available after expiry or deactivation.
- The system must enforce analytics permissions server-side.

## Nonfunctional Requirements

- Redemption histories must be paginated.
- Aggregations must be reproducible from immutable redemption and invoice records.
- Report access and exports must be audited.
- Queries must respect tenant and security boundaries.
- Financial totals must use money-safe arithmetic.
- Figures should be near real time after invoice finalization; the freshness SLA must be defined.

## Validations & Limitations

- Usage count = finalized successful redemptions only.
- Total discount = sum of finalized applied `discount_amount`, per currency.
- Billed after discount = sum of `final_amount`; original total = sum of `original_amount`.
- Validation attempts, reservations, and failed payments never increment usage.
- Refunds and credits do not erase the original redemption.
- Card and payment credentials are never report fields.
- Searching and filtering redemptions by workspace, admin, plan, and date range is specified in US-BIL-PRO-015.
- Export of redemptions is specified here but is not in the prototype.

## Acceptance Criteria

- **AC(1) — Successful Usage Count:** Given a promo with three finalized redemptions and two failed attempts, When the list loads, Then its usage count is 3.
- **AC(2) — Workspace Drill-Down:** Given a promo redeemed by several workspaces, When its detail is opened, Then each redemption shows the correct `workspace_id` and invoice.
- **AC(3) — Before and After Amounts:** Given a listed redemption, When the row is viewed, Then original, discount, and final amounts match the finalized invoice snapshot.
- **AC(4) — Total Discount Calculated:** Given five redemptions of a 20% promo on three $179 and two $399 invoices, When the summary is calculated, Then original total = $1,335.00, total discount = $267.00, billed after discount = $1,068.00.
- **AC(5) — Failed Attempt Excluded:** Given a workspace's payment failed after validation, When analytics are recalculated, Then usage and total discount do not change and the attempt is listed with its reason.
- **AC(6) — Expired Promo Still Reportable:** Given an expired or inactive promo, When its detail is opened, Then historical usage and totals are available.
- **AC(7) — Currencies Not Mixed:** Given redemptions in more than one currency, When the summary is shown, Then totals are grouped by currency.
- **AC(8) — Unauthorized Analytics Blocked:** Given a Backoffice user without promo-reporting permission, When the data is requested, Then access is denied and the attempt is logged.
- **AC(9) — Platform Totals Reconcile:** Given the list totals show 13 successful redemptions, When each promo's usage is summed, Then the sum is 13 and the total discount granted equals the sum of the per-promo totals.
- **AC(10) — Usage Against Cap:** Given a promo with a cap of 200 and 3 redemptions, When the detail is opened, Then Successful uses shows 3 of 200.

## Notification / System Messages

| Trigger | Message |
|---|---|
| No usage | This promo code has not been successfully redeemed yet. |
| Redemptions note | Amounts match the finalized invoice snapshot for each workspace. |
| Failed attempts note | Kept for audit. These never count toward usage or total discount, and the workspace can still redeem the code. |
| Report export ready | Promo code usage report is ready. |
| Unauthorized | You do not have permission to view promo code reporting. |
| Mixed currencies | Discount totals are shown separately by currency. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| promo_code_id | UUID | Required | Read-only | Promo service | Filter and group key |
| successful_usage_count | Integer | Required | Read-only | Billing ledger | Finalized redemptions |
| total_usage_cap | Integer | Optional | Read-only | Promo | Shown as "of {cap}" |
| failed_attempt_count | Integer | Required | Read-only | Billing ledger | FAILED and RELEASED attempts |
| workspace_id | UUID | Required | Read-only | Tenant directory | Immutable identity |
| workspace_display_name | String | Required | Read-only | Tenant directory | Current display name |
| workspace_plan_at_redemption | String | Required | Read-only | Redemption snapshot | Shown on the row; filter in US-BIL-PRO-015 |
| actor_display_name / actor_email | String | Required | Read-only | Redemption snapshot | Who redeemed; PII, permission-controlled |
| redemption_id | UUID | Required | Read-only | Billing ledger | Drill-down |
| invoice_id | String | Required | Read-only | Billing | Linked invoice |
| billing_context_type | Enum | Required | Read-only | Billing | Plan / Add-on / Renewal |
| eligible_target_id | String | Required | Read-only | Catalogue | Item purchased or renewed |
| original_amount / discount_amount / final_amount | Money | Required | Read-only | Invoice snapshot | Before / applied / after |
| currency | ISO currency | Required | Read-only | Billing | Aggregation group |
| redemption_status | Enum | Required | Read-only | Billing ledger | Success and failure audit |
| failure_reason | String | Optional | Read-only | Billing ledger | Failed and abandoned attempts |
| redeemed_at | DateTime (UTC) | Conditional | Read-only | Billing ledger | Successful time |
| total_discount_by_currency | Map<currency, Money> | Required | Read-only | Aggregation | No FX mixing |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Finance/Ops | View, report, export if granted | Platform authorized scope | Server-side permission |
| Backoffice Promo Admin | View usage of promos | Platform | — |
| Support | View for investigation if granted | Authorized scope | Read-only |
| Product/Commercial | Aggregates only, if granted | Platform | No workspace-level detail unless granted |
| Workspace users | None | Own workspace only | Use Billing History instead |

## Dependencies

- US-BIL-PRO-003, 004, and 005 finalized redemption and invoice records.
- US-BIL-PRO-007 list and US-BIL-PRO-011 detail page.
- Reporting and aggregation service; workspace identity directory.

## Risks / Compliance Considerations

- Counting validations or failed payments as usage would overstate both adoption and spend.
- Summing nominal instead of applied discounts would overstate promotional cost.
- Workspace-level billing data in Backoffice requires strict role scoping.

## Reflection / Impact Analysis

Usage reporting is only trustworthy if it is derived from the same finalized records that produced the invoices. This story adds no new calculation; it presents what the billing ledger already proves.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — read-only over finalized records. |
| Negotiable | Yes — tiles and columns are negotiable. |
| Valuable | Yes — controls promotional spend and speeds investigations. |
| Estimable | Yes — fields and aggregations are defined. |
| Small | Yes — excludes billing calculation and the page shells. |
| Testable | Yes — totals reconcile to listed rows. |

## Definition of Done

- List and detail show the defined usage figures.
- Totals reconcile exactly to listed redemptions in tests.
- Failed attempts are listed separately and excluded from all totals.
- Pagination and server-side aggregation are implemented.
- Permissions are enforced server-side and access is audited.
