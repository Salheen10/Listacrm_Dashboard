# US-BIL-PRO-001 — Create a Promo Code in Backoffice and Synchronize It with Stripe

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing Administration |
| Story Split Context | Split story 1 of 16. Owns the create contract: field validation, internal record creation, Stripe synchronization, resulting status, and creation audit. The wizard experience is US-BIL-PRO-008; availability check is 009; drafts are 010; fixed-amount warning is 013; usage cap is 014. Excludes redemption, renewal application, invoice display, and analytics. |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin, Product/Commercial Admin, Support (read-only where authorized) |
| Priority | P0 |
| Source Basis | User requirement; ListaCRM PRD 10.11; ListaCRM BRD Billing & Management; User Story Structure master; Backoffice prototype `/promo-codes/new`. |
| Change vs baseline | UTC-only validity; mandatory scope; "applies to" rule per target type; renewal scope selected by plan; fixed amount applied per line and capped; Draft and Syncing statuses; optional usage cap field. |

## Description

As an authorized Backoffice Promo Admin, I want to create a governed promo code and synchronize its billing representation with Stripe, so that ListaCRM can offer controlled discounts for Plans, Add-ons, or Renewals with clear validity, scope, and audit evidence.

## Business Goal

Let Commercial and Ops teams create discounts without engineering involvement while keeping billing scope deterministic, Stripe consistent, and every change auditable.

## Primary Path

1. Open Backoffice > Billing > Promo Codes and choose Create promo code.
2. Enter a unique customer-facing promo code, an internal display name, a customer-facing label, and optional campaign notes.
3. Select the target type: Plan, Add-on, or Renewal.
4. Select the discount mode: Percentage, Fixed amount, or Full discount.
5. Enter the discount value where the mode requires one. Currency is USD in R1.
6. For Plan and Renewal targets, choose the billing interval first: Monthly, Annual, or Both (US-BIL-PRO-016). Then select the eligible scope: plans for Plan and Renewal targets, add-ons for an Add-on target.
7. Optionally set a total usage cap (US-BIL-PRO-014).
8. Set the validity start and end date and time, in UTC.
9. Review the configuration and the pre-flight checks, then submit.
10. The system validates authorization, uniqueness, discount bounds, scope completeness, and validity dates server-side.
11. The system creates the ListaCRM promo record with sync status Pending.
12. The system creates the Stripe coupon and promotion code with an idempotency key and stores only their references.
13. On success, sync status becomes Synced and the promo status resolves to Active or Scheduled from `start_at`.
14. The system writes an immutable creation audit event and the provider synchronization outcome.
15. The admin lands on the promo detail page with a confirmation message.

## Alternative Paths

- **ALT(1) — Creation Cancelled:** If the admin cancels before submission, no ListaCRM record and no Stripe object are created.
- **ALT(2) — Duplicate Code:** If the normalized code already exists, including on a draft, creation is blocked and Stripe is not called.
- **ALT(3) — Invalid Discount Value:** Percentage ≤ 0 or > 100, or fixed amount ≤ 0, blocks creation.
- **ALT(4) — Invalid Validity Window:** `end_at` not later than `start_at` blocks creation.
- **ALT(5) — Missing Eligible Scope:** No plan or add-on selected blocks creation for every target type.
- **ALT(6) — Stripe Transient Failure:** The promo is saved with sync status Failed and status Sync failed, is not redeemable, and can be retried (US-BIL-PRO-012) without creating duplicate Stripe objects.
- **ALT(7) — Stripe Permanent Rejection:** The promo stays non-redeemable with a typed failure reason.
- **ALT(8) — Timeout After Stripe Submission:** The system reconciles by idempotency key before any retry and never creates a duplicate Stripe object.
- **ALT(9) — Unauthorized Admin:** The request is denied server-side and audited.
- **ALT(10) — Full Discount:** No discount value is entered. The eligible subtotal becomes zero; taxes and fees follow configured billing behaviour; no negative charge is created.
- **ALT(11) — Future Start:** The promo is created as Scheduled and is not redeemable before `start_at`.
- **ALT(12) — Fixed Amount At or Above an Item Price:** Creation is allowed with a warning (US-BIL-PRO-013).

## Functional Requirements

- The system must allow only authorized Backoffice roles to create promo codes.
- The system must support PLAN, ADD_ON, and RENEWAL target types and PERCENTAGE, FIXED_AMOUNT, and FULL_DISCOUNT modes.
- The system must require a unique promo code, normalized to uppercase, limited to letters, digits, and hyphens, up to 24 characters.
- The system must require an internal display name and a customer-facing label; description is optional, up to 500 characters.
- The system must require `start_at` and `end_at`, entered, stored, evaluated, and displayed in UTC. The form must not offer a timezone selector.
- The system must persist the timezone on the record with the fixed value UTC.
- The system must require at least one eligible catalogue item and store stable catalogue identifiers, not display names.
- The system must scope a Renewal promo by plan only; add-ons cannot be selected or excluded on a Renewal promo.
- The system must record what the discount applies to: base plan line (PLAN), selected add-on line (ADD_ON), or total renewal invoice (RENEWAL).
- The system must validate discount values and never allow an applied discount to exceed the eligible subtotal.
- The system must create the Stripe representation with an idempotency key and retain only the references needed for reconciliation.
- The system must hold a typed Stripe sync status: Disabled, Pending, Synced, or Failed.
- The system must keep a promo non-redeemable until Stripe synchronization is Synced.
- The system must derive the promo status after creation: Active when `start_at` ≤ now, otherwise Scheduled.
- The system must audit the creation event and every provider synchronization outcome.
- The system must never store or expose Stripe secret keys, card details, or raw payment credentials.

## Nonfunctional Requirements

- Creation must be idempotent across network retries and double submission.
- Server-side authorization must protect every create endpoint.
- Provider errors must be observable without leaking secrets or payment data.
- Internal state and Stripe reference state must be consistent after every outcome.
- Backoffice creation must work when MLS/IDX is unavailable.
- Audit records must be searchable by promo_code_id, actor, Stripe reference, and timestamp.

## Validations & Limitations

- Uniqueness is checked on the normalized code across every status, including Draft, Inactive, and Expired.
- Percentage range: > 0 and ≤ 100. Fixed amount: > 0, in USD.
- Full Discount takes no manual value.
- Validity is evaluated by exact UTC timestamp, not by the browser's calendar date. Local-time display is out of scope.
- Eligible items must be active catalogue items.
- Creation does not guarantee future redemption if the code later expires, is deactivated, or its target becomes ineligible.
- Per-promo timezone selection is out of scope for R1.

## Acceptance Criteria

- **AC(1) — Authorized Creation:** Given valid configuration, When an authorized admin submits, Then exactly one ListaCRM promo record and exactly one Stripe coupon and promotion code exist and the Stripe references are stored.
- **AC(2) — Duplicate Code Blocked:** Given a promo with the same normalized code exists, When another is submitted, Then creation is blocked and Stripe is not called.
- **AC(3) — Percentage Bounds Enforced:** Given a percentage of 0 or 120, When submitted, Then the request is rejected and Stripe is not called.
- **AC(4) — Validity Window Enforced:** Given `end_at` ≤ `start_at`, When submitted, Then no redeemable promo is created.
- **AC(5) — Scope Required:** Given no plan or add-on is selected, When submitted, Then creation is blocked for Plan, Add-on, and Renewal targets alike.
- **AC(6) — Provider Failure Is Typed:** Given Stripe returns a non-retryable rejection, When creation is processed, Then the provider reason is recorded, sync status is Failed, and the code is not redeemable.
- **AC(7) — Retry Does Not Duplicate:** Given a timeout after Stripe submission, When creation is retried, Then reconciliation by idempotency key prevents a duplicate provider object.
- **AC(8) — Full Discount Created:** Given Full discount with valid scope and dates, When creation succeeds, Then no fixed or percentage value is required or stored.
- **AC(9) — Unauthorized Creation Blocked:** Given a user without promo-management permission, When the endpoint is called, Then the action is denied and an authorization audit event is written.
- **AC(10) — Scheduled by UTC:** Given the current time is 2026-10-07 12:00 UTC and `start_at` is 2026-10-08 00:00, When the promo is created, Then its status is Scheduled regardless of the admin's browser timezone.
- **AC(11) — Renewal Scoped by Plan:** Given a Renewal target, When the scope step is shown, Then only plans can be selected and the record states that the discount applies to the total renewal invoice.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Promo created | Promo code {code} was created successfully. |
| Scheduled promo | Promo code {code} is scheduled to become active on {start_at}. |
| Duplicate code | This promo code already exists. Use a different code. |
| Missing code | Enter a promo code. |
| Missing internal name | Enter an internal display name. |
| Missing customer label | Enter the customer-facing label. |
| Invalid percentage | Enter a percentage greater than 0 and up to 100. |
| Invalid fixed amount | Enter a fixed amount greater than 0. |
| Missing scope | Select at least one eligible {plan / add-on}. |
| Missing start | Set a start date and time. |
| Missing end | Set an end date and time. |
| Invalid validity | The promo end date must be later than the start date. |
| Stripe sync failed | Promo code was saved but is not usable because Stripe synchronization failed. Review the provider error and retry. |
| Unauthorized | You do not have permission to manage promo codes. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| promo_code_id | UUID | Required | Read-only | ListaCRM | Primary identifier |
| code | String(24) | Required | Editable before creation | Backoffice | Uppercase A–Z, 0–9, hyphen; unique when normalized |
| name | String | Required | Editable | Backoffice | Internal display name |
| customer_label | String | Required | Editable | Backoffice | Shown at checkout and on the invoice |
| description | Text(500) | Optional | Editable | Backoffice | Campaign notes; no secrets |
| target_type | Enum PLAN / ADD_ON / RENEWAL | Required | Locked after first redemption | Backoffice | Determines what the discount applies to |
| discount_mode | Enum PERCENTAGE / FIXED_AMOUNT / FULL_DISCOUNT | Required | Locked after first redemption | Backoffice | Defines the calculation |
| discount_value | Decimal | Conditional | Locked after first redemption | Backoffice | Required for percentage and fixed only |
| currency | ISO currency code | Required | Read-only in R1 | System | USD |
| eligible_target_ids | Array<String> | Required | Locked after first redemption | Catalogue | At least one; plans for PLAN/RENEWAL, add-ons for ADD_ON |
| billing_interval | Enum MONTHLY / ANNUAL / BOTH | Conditional | Locked after first redemption | Backoffice | PLAN and RENEWAL only; default BOTH (US-BIL-PRO-016) |
| total_usage_cap | Integer | Optional | Controlled edit | Backoffice | Null = unlimited; see US-BIL-PRO-014 |
| start_at | DateTime (UTC) | Required | Controlled edit | Backoffice | UTC in R1 |
| end_at | DateTime (UTC) | Required | Controlled edit | Backoffice | Must be > start_at |
| timezone | String (IANA) | Required | Read-only | System | Fixed to UTC in R1 |
| status | Enum | Required | Derived | System | Draft / Syncing / Sync failed / Scheduled / Active / Inactive / Expired |
| stripe_coupon_ref | String | Conditional | Read-only | Stripe | Reference only |
| stripe_promotion_ref | String | Conditional | Read-only | Stripe | Reference only |
| stripe_sync_status | Enum | Required | Read-only | System | Disabled / Pending / Synced / Failed |
| stripe_failure_reason | String | Optional | Read-only | Stripe | Typed provider reason, no secrets |
| created_by_user_id | UUID | Required | Read-only | Auth | Audit |
| created_at / updated_at | DateTime | Required | Read-only | System | Audit |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | Create and manage | Platform-wide | Server-side permission required |
| Backoffice Finance/Ops | Create and manage if granted | Platform-wide | No access to payment secrets |
| Support | View only if granted | Authorized support scope | Cannot create or change discount economics |
| Workspace users | None in Backoffice | Own workspace | Can only redeem eligible codes in billing surfaces |

## Dependencies

- Stripe billing integration and secret management.
- ListaCRM commercial catalogue for plan and add-on identifiers and prices.
- Backoffice RBAC.
- Audit and event logging.
- Idempotency and correlation support for Stripe create operations.

## Risks / Compliance Considerations

- Internal and Stripe discount definitions can drift if synchronization is not explicit.
- Over-broad targeting can leak revenue; mandatory scope reduces this.
- A fixed amount at or above an item price behaves as a hidden full discount (mitigated by US-BIL-PRO-013).
- UTC-only validity can surprise admins working in local time; every surface must state the UTC basis.
- Secrets or payment data must never be stored in promo configuration.

## Reflection / Impact Analysis

This story creates the governed discount object only. ListaCRM owns commercial eligibility and audit metadata; Stripe owns the billing transaction representation. Keeping creation separate from redemption stops provider lifecycle concerns from mixing with checkout eligibility.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — bounded to creation and provider synchronization. |
| Negotiable | Yes — labels and layout can change without changing the billing contract. |
| Valuable | Yes — removes engineering dependence for discount setup. |
| Estimable | Yes — explicit fields, validations, provider boundary, and outcomes. |
| Small | Yes — wizard UX, drafts, availability check, and warnings are separate stories. |
| Testable | Yes — positive, validation, provider failure, retry, and authorization paths are measurable. |

## Definition of Done

- Create flow is implemented with server-side RBAC.
- Stripe synchronization is idempotent and stores references only.
- All validation and failure paths are covered by automated tests.
- Creation and provider outcomes are audit logged.
- A promo is non-redeemable until provider synchronization is Synced.
- UTC handling is verified from at least two browser timezones.
- Data fields and API contracts are documented.
- No IDX/MLS dependency is introduced.
