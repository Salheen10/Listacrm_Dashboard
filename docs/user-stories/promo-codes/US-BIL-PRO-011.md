# US-BIL-PRO-011 — View Promo Code Detail, Stripe References, and Audit Trail

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing / Promo Code Detail |
| Story Split Context | Split story 11 of 16. New. Owns the promo detail page: header, configuration, Stripe references, audit trail, and the placement of actions. Usage figures and the redemptions table are US-BIL-PRO-006; deactivate and reactivate are 002; retry sync is 012. |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin, Support (read-only) |
| Priority | P0 |
| Source Basis | Baseline US-BIL-PRO-002 steps 1–2; Backoffice prototype `/promo-codes/:id`. |
| Change vs baseline | New story. The baseline required reviewing a promo's state but did not specify the page. |

## Description

As an authorized Backoffice Promo Admin, I want one page that shows a promo code's full configuration, its Stripe references, and everything that has happened to it, so that I can answer any question about a code and take the right action without leaving Backoffice.

## Business Goal

Make each promo code self-explanatory for operators, Finance, and Support, and remove the need to open Stripe to understand a discount.

## Primary Path

1. Open a promo code from the list.
2. The header shows a breadcrumb back to the list, the code, its status, its Stripe sync status, the internal name, and the customer-facing label.
3. The header shows the actions available for the current status.
4. A row of summary tiles shows usage (US-BIL-PRO-006).
5. The Redemptions section spans the page width, with search and filters (US-BIL-PRO-006 and 015). Failed attempts follow below it.
6. The Configuration card shows target type, what the discount applies to, discount mode and value, currency, eligible scope, start and end in UTC, the per-workspace rule, and the total cap.
7. The Stripe card shows sync status, coupon reference, and promotion code reference.
8. The Audit trail card lists every event for the promo, newest first, with actor and UTC timestamp.

## Alternative Paths

- **ALT(1) — Unknown Promo:** The identifier does not exist; show a not-found message with a link back to the list.
- **ALT(2) — Active or Scheduled:** The header offers Deactivate.
- **ALT(3) — Inactive Inside Validity:** The header offers Reactivate, and Configuration shows who deactivated the promo, when, and why.
- **ALT(4) — Inactive or Expired Outside Validity:** No lifecycle action is offered.
- **ALT(5) — Sync Failed:** The header offers Retry Stripe sync and a banner explains that the code is not redeemable.
- **ALT(6) — Syncing:** A disabled "Syncing with Stripe…" action is shown.
- **ALT(7) — Has Redemptions:** Configuration shows that discount terms are locked.
- **ALT(8) — Not Synced Yet:** Stripe references show a dash.
- **ALT(9) — Draft:** Opening a draft goes to the wizard, not to this page (US-BIL-PRO-010).
- **ALT(10) — Read-only Role:** Support sees everything but no actions.
- **ALT(11) — Message After an Action:** The result of create, deactivate, reactivate, or retry is shown as a dismissible banner.
- **ALT(12) — Unauthorized:** Denied server-side.

## Functional Requirements

- The system must provide a detail page addressable by promo identifier.
- The system must show the code, status, and Stripe sync status in the header, each with a text label.
- The system must show the internal name and the customer-facing label.
- The system must show, for the configuration: target type; applies to; discount mode and value; currency; eligible scope as individual items; start and end; per-workspace rule; total cap or Unlimited.
- The system must state "applies to" as: Base plan line only (Plan), Selected add-on line only (Add-on), or Total renewal invoice: plan + add-ons + extra seats (Renewal).
- The system must label the scope "Eligible plans" for Renewal promos.
- The system must show every date and time with an explicit UTC indication.
- The system must show deactivation actor, time, and reason when the promo is Inactive.
- The system must show the locked-terms notice when at least one successful redemption exists.
- The system must show Stripe sync status and references, and state that only references are stored.
- The system must show the audit trail newest first with event, actor, and timestamp.
- The system must offer only the actions valid for the current status and the actor's permission.
- The system must show a not-found state for an unknown identifier.
- The system must enforce view permission server-side.

## Nonfunctional Requirements

- The page must load configuration, usage, and the first page of redemptions within the Backoffice performance budget.
- The audit trail must be paginated or lazily loaded for long histories.
- Layout must remain readable at tablet width; the side column moves below the main column on narrow screens.
- No Stripe secret, card detail, or raw provider payload may be rendered.

## Validations & Limitations

- The page is read-only apart from lifecycle and sync actions; editing configuration after creation is out of scope for R1.
- The audit trail shows promo events only; redemption events are in the redemptions and failed attempts sections.
- Stripe references are shown as text; deep links into the Stripe dashboard are out of scope for R1.

## Acceptance Criteria

- **AC(1) — Configuration Shown:** Given a 20% Plan promo for Growth and Brokerage, When its detail opens, Then Configuration shows target type Plan, applies to Base plan line only, discount Percentage · 20% off, and two scope items.
- **AC(2) — Renewal Wording:** Given a Renewal promo, When its detail opens, Then applies to reads "Total renewal invoice: plan + add-ons + extra seats" and the scope is labelled Eligible plans.
- **AC(3) — Actions by Status:** Given promos in Active, Inactive-inside-validity, Sync failed, and Expired states, When each detail opens, Then they offer Deactivate, Reactivate, Retry Stripe sync, and no action respectively.
- **AC(4) — Deactivation Record:** Given an Inactive promo, When its detail opens, Then the deactivation actor, UTC time, and reason are shown.
- **AC(5) — Locked Terms Notice:** Given a promo with at least one redemption, When its detail opens, Then the locked-terms notice is shown; with zero redemptions it is not.
- **AC(6) — Stripe References:** Given a synced promo, When its detail opens, Then coupon and promotion references are shown; given a sync-failed promo, Then both show a dash.
- **AC(7) — Audit Order:** Given a promo that was created, synced, and deactivated, When its detail opens, Then the audit trail lists deactivation first and creation last, each with actor and UTC time.
- **AC(8) — Not Found:** Given an identifier that does not exist, When the page is opened, Then "This promo code does not exist." is shown with a link to the list.
- **AC(9) — Read-only Role:** Given a Support user, When the detail opens, Then no Deactivate, Reactivate, or Retry action is available.
- **AC(10) — UTC Indicated:** Given any promo, When its detail opens, Then start, end, redemption, and audit times are each marked as UTC.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Header subtitle | {internal name} · shown to customers as "{customer label}" |
| Not redeemable (sync failed) | Not redeemable. The promo code was saved but Stripe synchronization failed. Review the provider error and retry — retrying never creates a duplicate Stripe object. |
| Locked terms | Discount terms are locked after the first successful redemption. Create a new promo code for new economics. |
| Stripe card note | References only. No Stripe keys or card data are stored on the promo record. |
| Not found | This promo code does not exist. Back to promo codes |
| Per-workspace rule | One successful use |
| No cap | Unlimited |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| promo_code_id | UUID | Required | Read-only | Route | Page key |
| code, name, customer_label | String | Required | Read-only | Promo | Header |
| status, stripe_sync_status | Enum | Required | Read-only | Derived / Promo | Header pills |
| target_type, applies_to | Enum / String | Required | Read-only | Promo / Derived | Configuration |
| discount_mode, discount_value, currency | Enum / Decimal / ISO | Required | Read-only | Promo | Configuration |
| eligible_target_ids | Array<String> | Required | Read-only | Promo | Shown as individual items |
| start_at, end_at | DateTime (UTC) | Required | Read-only | Promo | Marked UTC |
| total_usage_cap | Integer | Optional | Read-only | Promo | Unlimited when null |
| manual_deactivated_at / by / reason | DateTime / UUID / Enum | Optional | Read-only | Promo | Shown when Inactive |
| stripe_coupon_ref, stripe_promotion_ref | String | Conditional | Read-only | Stripe | Dash when absent |
| audit_events | Array<{event, actor, at}> | Required | Read-only | Audit log | Newest first |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | View and act | Platform | Actions per status |
| Backoffice Finance/Ops | View; act if granted | Platform | — |
| Support | View only | Authorized scope | No actions |
| Workspace users | None | — | No Backoffice access |

## Dependencies

- US-BIL-PRO-001 promo record; US-BIL-PRO-006 usage sections.
- US-BIL-PRO-002 and 012 for the actions.
- Audit log service.

## Risks / Compliance Considerations

- Rendering raw provider payloads could expose sensitive data; only references are shown.
- An ambiguous time display would cause disputes about when a promo ended; UTC is always stated.

## Reflection / Impact Analysis

The detail page is where governance becomes visible: what the code does, who changed it, and what it cost. Keeping it read-only apart from lifecycle actions protects the historical record.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — needs only the promo record and audit log. |
| Negotiable | Yes — card layout and order are negotiable. |
| Valuable | Yes — single source for investigation. |
| Estimable | Yes. |
| Small | Yes — usage and actions are separate stories. |
| Testable | Yes. |

## Definition of Done

- Detail page is implemented for every non-draft status.
- Configuration, Stripe, and audit sections show the specified fields.
- Actions follow status and permission.
- UTC is indicated on every timestamp.
- Not-found and unauthorized states are implemented.
