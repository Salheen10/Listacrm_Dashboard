# ListaCRM — Promo Codes & Discount Governance · User Story Pack v2

**Epic:** Billing, Plans & Commercial Governance
**Feature:** Promo Codes & Discount Governance
**Modules:** Backoffice Dashboard / Billing · Plans & Add-ons checkout · Workspace Billing History · Stripe billing integration
**Personas:** Backoffice Promo Admin, Backoffice Finance/Ops, Support (read-only), Workspace Owner / authorized billing user
**Core product rule:** Promo codes affect billing only. They never alter CRM activation and never make IDX/MLS mandatory.

This pack replaces `ListaCRM_Promo_Codes_Stories_Final.docx`. Stories 001–006 keep their IDs and are updated with every decision taken while building the Backoffice prototype. Stories 007–016 are new: they cover Backoffice functions that exist in the prototype but had no story.

## Stories and sequence

| Order | Story ID | Story | Priority | Depends on | Status vs baseline |
|---|---|---|---|---|---|
| 1 | [US-BIL-PRO-001](US-BIL-PRO-001.md) | Create a Promo Code in Backoffice and Synchronize It with Stripe | P0 | Stripe credentials, catalogue | Updated |
| 2 | [US-BIL-PRO-008](US-BIL-PRO-008.md) | Guide Promo Creation Through a Three-Step Wizard with Live Preview | P0 | 001 | New |
| 3 | [US-BIL-PRO-009](US-BIL-PRO-009.md) | Check Promo Code Availability Before Submission | P1 | 001 | New |
| 4 | [US-BIL-PRO-013](US-BIL-PRO-013.md) | Warn When a Fixed Amount Meets or Exceeds an Eligible Item Price | P1 | 001, 008 | New |
| 5 | [US-BIL-PRO-014](US-BIL-PRO-014.md) | Limit Total Redemptions with an Optional Usage Cap | P1 | 001, 003 | New (scope addition) |
| 6 | [US-BIL-PRO-010](US-BIL-PRO-010.md) | Save and Resume a Promo Code Draft | P2 | 001, 008 | New |
| 7 | [US-BIL-PRO-007](US-BIL-PRO-007.md) | Browse, Search, and Filter Promo Codes in Backoffice | P0 | 001 | New |
| 8 | [US-BIL-PRO-011](US-BIL-PRO-011.md) | View Promo Code Detail, Stripe References, and Audit Trail | P0 | 001, 007 | New |
| 9 | [US-BIL-PRO-002](US-BIL-PRO-002.md) | Manage Promo Code Lifecycle, Validity, Scope, and Availability | P0 | 001, 011 | Updated |
| 10 | [US-BIL-PRO-012](US-BIL-PRO-012.md) | Retry a Failed Stripe Synchronization from Backoffice | P0 | 001, 011 | New |
| 11 | [US-BIL-PRO-003](US-BIL-PRO-003.md) | Validate and Apply a Promo Code to an Eligible Plan or Add-on Purchase | P0 | 001, 002, checkout | Updated |
| 12 | [US-BIL-PRO-004](US-BIL-PRO-004.md) | Schedule and Apply a Promo Code to Renewal and Auto-Renew Billing | P0 | 001, 002, renewal engine | Updated |
| 13 | [US-BIL-PRO-005](US-BIL-PRO-005.md) | Show Promo Code Discount Evidence on Invoices and Workspace Billing History | P0 | 003, 004, invoice sync | Updated |
| 14 | [US-BIL-PRO-006](US-BIL-PRO-006.md) | Track Promo Code Redemption Usage, Workspace Details, and Total Discount in Backoffice | P1 | 003, 004, 005, 011 | Updated |
| 15 | [US-BIL-PRO-015](US-BIL-PRO-015.md) | Search and Filter Redemptions on the Promo Code Detail Page | P1 | 006, 011 | New |
| 16 | [US-BIL-PRO-016](US-BIL-PRO-016.md) | Limit Plan and Renewal Promos by Billing Interval (Monthly, Annual, or Both) | P1 | 001, 003, 004, 008 | New |

## Cross-story product rules

1. A promo code may be successfully redeemed by the same workspace only once. Validating or previewing a code never consumes it. The key is `workspace_id`, not user or email.
2. Target types are `PLAN`, `ADD_ON`, and `RENEWAL`. Discount modes are `PERCENTAGE`, `FIXED_AMOUNT`, and `FULL_DISCOUNT`.
3. What the discount applies to:
   - `PLAN`: the base plan line only.
   - `ADD_ON`: the selected add-on line only.
   - `RENEWAL`: the full pre-tax recurring renewal invoice of a workspace on an eligible plan: base plan + all active add-ons + extra seats.
4. A `FIXED_AMOUNT` discount is applied once per eligible invoice line, never per unit, and is capped at the eligible subtotal. The applied amount, not the nominal amount, is what is stored and reported.
5. `FULL_DISCOUNT` is 100% of the eligible subtotal. It never produces a negative balance, and an invoice is still created.
6. Eligible scope is mandatory. A promo with no selected plan or add-on cannot be created.
7. All promo validity times are entered, stored, evaluated, and displayed in UTC in R1. There is no timezone selector.
8. One promo code per invoice. Codes do not stack.
8a. Plan and Renewal promos apply to monthly plans, annual plans, or both (US-BIL-PRO-016). Add-on promos have no billing interval.
9. A redemption is final only after the billing event is finalized. Failed or abandoned payments do not consume the workspace's eligibility or count toward usage, discount totals, or the usage cap.
10. A promo is redeemable only when its Stripe synchronization status is `Synced`. Provider drift fails safe: redemption is blocked.
11. Discount mode, value, target type, and eligible scope are locked after the first successful redemption.
12. Original amount, discount amount, and final amount are persisted and shown wherever a discounted invoice appears.
13. Money is stored in integer minor units and calculated with money-safe arithmetic. Totals are grouped by currency. R1 billing currency is USD.
14. Every create, change, sync, and redemption outcome is audit logged. No Stripe secret keys or card data are stored on, or exposed through, promo records.

## Promo status model

| Status | Derived when | Redeemable |
|---|---|---|
| Draft | Saved without creation (US-BIL-PRO-010) | No |
| Syncing | Stripe synchronization pending | No |
| Sync failed | Stripe synchronization failed | No |
| Scheduled | Synced, not deactivated, now < `start_at` | No |
| Active | Synced, not deactivated, `start_at` ≤ now ≤ `end_at` | Yes |
| Inactive | Manually deactivated | No |
| Expired | now > `end_at` | No |

Stripe sync status: `Disabled` (draft) · `Pending` · `Synced` · `Failed`.

## Open decisions for refinement

| ID | Decision needed | Default written into the stories | Stories affected |
|---|---|---|---|
| OD-1 | May `Extra Seat` be selected as an `ADD_ON` promo target? The baseline said seat discounts were out of scope; the prototype offers it. | Allowed, with the per-line fixed-amount rule (rule 4). Remove it from the catalogue filter if the answer is no. | 001, 003, 008, 013 |
| OD-2 | Is the total usage cap in R1? The baseline listed a global cap as future scope; the approved screens show it. | In scope as US-BIL-PRO-014, optional, default Unlimited. | 001, 003, 004, 014 |
| OD-3 | Are drafts in R1? | In scope as US-BIL-PRO-010 at P2; can be dropped without affecting other stories. | 007, 008, 010 |
| OD-4 | Does a draft reserve its code? | Yes. The availability check treats draft codes as taken. | 009, 010 |
| OD-5 | Can a scheduled (not yet active) promo be deactivated? | Yes. | 002 |

## Prototype reference

The Backoffice behaviour described in stories 001, 002, 006, and 007–015 is implemented as a clickable prototype with mock data and a simulated Stripe sync.

| Screen | Route | Stories |
|---|---|---|
| Promo codes list | `/promo-codes` | 007, 010, 012 |
| Create promo code wizard | `/promo-codes/new` | 001, 008, 009, 010, 013, 014, 016 |
| Promo code detail | `/promo-codes/:id` | 002, 006, 011, 012, 015 |

Workspace-side stories (003, 004, 005) are not in the prototype.


---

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


---

# US-BIL-PRO-002 — Manage Promo Code Lifecycle, Validity, Scope, and Availability

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing Administration |
| Story Split Context | Split story 2 of 16. Owns status derivation, automatic expiry, manual deactivation with a reason, reactivation, and the lock on economic fields. Viewing the promo is US-BIL-PRO-011; retrying Stripe sync is 012. Excludes workspace redemption and invoice calculation. |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin, Support (read-only) |
| Priority | P0 |
| Source Basis | User requirement; ListaCRM plan/add-on lifecycle model; User Story Structure master; Backoffice prototype `/promo-codes/:id`. |
| Change vs baseline | Deactivation requires a reason from a fixed list and a confirmation step; reactivation rule made explicit; status model extended with Draft, Syncing, and Sync failed; deactivation of scheduled promos allowed. |

## Description

As an authorized Backoffice Promo Admin, I want to manage the lifecycle and eligibility of an existing promo code, so that commercial offers can start, expire, or be withdrawn predictably without corrupting historical redemptions.

## Business Goal

Give commercial governance after creation while preserving historical evidence and preventing retroactive change to transactions that are already billed.

## Primary Path

1. Open a promo code from Backoffice > Billing > Promo Codes.
2. Review its status, Stripe sync status, validity, scope, and usage.
3. Choose Deactivate on an Active or Scheduled promo.
4. The system shows a confirmation panel explaining the effect and asks for a reason.
5. Select a reason and confirm.
6. The system records who deactivated the promo, when, and why, and sets the status to Inactive.
7. The system disables the Stripe promotion code so it cannot be redeemed at the provider.
8. New redemptions are blocked immediately; scheduled renewal applications of this promo become ineligible.
9. The system writes an audit event with before and after values.
10. The detail page shows the Inactive status, the deactivation record, and a confirmation message.

## Alternative Paths

- **ALT(1) — Promo Not Yet Active:** A future-start promo stays Scheduled and cannot be redeemed before `start_at`.
- **ALT(2) — Promo Expired:** At `end_at` the system resolves the promo as Expired without any admin action.
- **ALT(3) — Deactivation Cancelled:** Choosing Keep active closes the confirmation with no change and no audit event.
- **ALT(4) — Reactivation Within Validity:** An Inactive promo can be reactivated only while now is between `start_at` and `end_at` and Stripe state is Synced. The deactivation record is cleared and the action is audited.
- **ALT(5) — Reactivation Outside Validity:** If the validity window has ended, Reactivate is not offered; a new promo must be created.
- **ALT(6) — Economic Edit After Redemption:** With at least one successful redemption, discount mode, value, target type, and scope are locked. New economics require a new promo.
- **ALT(7) — Provider Disable Failure:** If Stripe disable fails, ListaCRM still blocks redemption and records a reconciliation-needed state.
- **ALT(8) — Target Removed:** If an eligible plan or add-on is retired, new use against it is blocked; historical usage is kept.
- **ALT(9) — Concurrent Admin Update:** A stale update is rejected by version check rather than silently overwriting.
- **ALT(10) — Deactivate a Scheduled Promo:** Allowed; the promo becomes Inactive and never starts unless reactivated.

## Functional Requirements

- The system must derive promo status from draft flag, Stripe sync status, manual deactivation, and the validity window, in that order of precedence.
- The system must block redemption before `start_at`, after `end_at`, while Inactive, and whenever Stripe sync is not Synced.
- The system must expire promos automatically at `end_at`.
- The system must allow authorized admins to deactivate an Active or Scheduled promo after confirming and selecting a reason.
- The system must offer these deactivation reasons: Campaign ended early, Budget reached, Created in error, Suspected misuse.
- The system must store deactivation actor, timestamp, and reason, and display them on the promo.
- The system must allow reactivation only inside the validity window and only with Stripe sync Synced.
- The system must preserve redemption records and invoice snapshots when a promo is changed or deactivated.
- The system must lock discount mode, value, target type, and scope after the first successful redemption and state this on the promo.
- The system must synchronize provider state on deactivation and reactivation.
- The system must fail safe for new redemptions when internal and provider state cannot be reconciled.
- The system must record before and after values for every lifecycle change.
- The system must protect against lost updates with optimistic concurrency.

## Nonfunctional Requirements

- Status changes must reach eligibility checks without stale-cache acceptance beyond the defined cache SLA.
- Historical invoice evidence must remain immutable.
- Lifecycle transitions must be deterministic and evaluated in UTC.
- Backoffice actions must be auditable and permission-controlled.
- Deactivation must not require downtime of CRM or unrelated billing operations.

## Validations & Limitations

- Deactivation affects future redemptions only and never reverses a paid invoice.
- Expired promos cannot be revived by extending `end_at`; create a new promo.
- Draft and Sync failed promos cannot be deactivated or reactivated; they are handled by US-BIL-PRO-010 and 012.
- Editing name, customer label, or description after creation is out of scope for R1.
- Validity is evaluated by exact UTC timestamp.

## Acceptance Criteria

- **AC(1) — Scheduled Code Cannot Redeem:** Given `start_at` is in the future, When a workspace validates the code, Then the result is not-yet-active and nothing is reserved.
- **AC(2) — Expired Code Cannot Redeem:** Given now is after `end_at`, When a workspace validates the code, Then the result is expired and no billing call is made.
- **AC(3) — Manual Deactivation:** Given an Active promo, When an admin confirms deactivation with a reason, Then status becomes Inactive, new redemptions are blocked immediately, and prior invoices are unchanged.
- **AC(4) — Reason Recorded:** Given a promo was deactivated with "Budget reached", When the detail page is opened, Then it shows the actor, UTC timestamp, and that reason.
- **AC(5) — Cancel Makes No Change:** Given the confirmation is open, When the admin chooses Keep active, Then status is unchanged and no audit event is written.
- **AC(6) — Reactivation Inside Window:** Given an Inactive promo inside its validity window with Stripe Synced, When the admin reactivates, Then status becomes Active and the action is audited.
- **AC(7) — Reactivation Not Offered After End:** Given an Inactive promo whose `end_at` has passed, When the detail or list is shown, Then Reactivate is not available.
- **AC(8) — Historical Economics Protected:** Given a promo has a successful redemption, When any actor attempts to change its discount value, Then the change is rejected.
- **AC(9) — Provider Drift Fails Safe:** Given ListaCRM marks the promo Inactive but Stripe state is uncertain, When a redemption is attempted, Then it is blocked until reconciliation completes.
- **AC(10) — Concurrent Update Protected:** Given two admins act on the same promo version, When the second stale action is submitted, Then it is rejected or refreshed, not silently applied.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Deactivation confirmation | Deactivate {code}? New redemptions are blocked immediately. Paid invoices and past redemptions stay unchanged. |
| Promo deactivated | Promo code {code} is now inactive. New redemptions are blocked. |
| Promo reactivated | Promo code {code} is active again. |
| Promo expired | Promo code {code} has expired. |
| Promo not active yet | This promo code becomes available on {start_at}. |
| Historical terms locked | Discount terms are locked after the first successful redemption. Create a new promo code for new economics. |
| Provider reconciliation required | Stripe state could not be confirmed. New redemptions are blocked until reconciliation completes. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| promo_code_id | UUID | Required | Read-only | ListaCRM | Promo identifier |
| status | Enum | Required | Derived | System | Draft / Syncing / Sync failed / Scheduled / Active / Inactive / Expired |
| version | Integer | Required | Read-only | System | Optimistic concurrency |
| manual_deactivated_at | DateTime (UTC) | Optional | Read-only | System | Lifecycle evidence |
| manual_deactivated_by | UUID | Optional | Read-only | Auth | Actor |
| deactivation_reason | Enum | Required at deactivation | Set at action | Backoffice | Campaign ended early / Budget reached / Created in error / Suspected misuse |
| successful_redemption_count | Integer | Required | Read-only | Billing ledger | > 0 locks economics |
| last_provider_sync_at | DateTime | Optional | Read-only | System | Reconciliation |
| last_provider_sync_status | Enum | Required | Read-only | System | Disabled / Pending / Synced / Failed |
| updated_by_user_id | UUID | Required | Read-only | Auth | Audit |
| updated_at | DateTime | Required | Read-only | System | Audit |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | Deactivate, reactivate | Platform | Cannot bypass the historical lock |
| Backoffice Finance/Ops | Same, if granted | Platform | — |
| Support | View only | Authorized scope | No lifecycle mutation |
| Workspace users | Validate and redeem only | Own workspace | Cannot manage lifecycle |

## Dependencies

- US-BIL-PRO-001 promo object and Stripe references; US-BIL-PRO-011 detail page.
- Central time service (UTC).
- Stripe synchronization adapter.
- Audit log and optimistic versioning.
- Commercial catalogue lifecycle.

## Risks / Compliance Considerations

- Post-redemption mutation would destroy auditability and invoice explainability.
- Provider/internal drift could keep a withdrawn offer redeemable.
- Stale cache could permit use after deactivation unless invalidation is designed.
- A free-text reason would be unreportable; the fixed list keeps deactivations analysable.

## Reflection / Impact Analysis

Promo codes are financial control objects, not editable content. Lifecycle management separates future eligibility from historical evidence and treats economic fields as immutable once a successful redemption exists.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — lifecycle can be tested without completing a purchase. |
| Negotiable | Yes — reason list and confirmation layout are negotiable. |
| Valuable | Yes — enables controlled withdrawal and expiry. |
| Estimable | Yes — clear state transitions and guards. |
| Small | Yes — excludes checkout, invoices, analytics, and sync retry. |
| Testable | Yes — time, deactivation, reactivation, drift, and concurrency cases are objective. |

## Definition of Done

- Status derivation is implemented, documented, and unit tested for every status.
- Time-based expiry is automated.
- Deactivation requires confirmation and a reason, and both are audited.
- Reactivation rules are enforced server-side.
- Provider-state reconciliation fails safe.
- Economic fields are locked after the first redemption.
- Concurrency protection is tested.


---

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


---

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


---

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


---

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


---

# US-BIL-PRO-007 — Browse, Search, and Filter Promo Codes in Backoffice

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing / Promo Codes |
| Story Split Context | Split story 7 of 16. New. Owns the promo codes list: navigation entry, table, search, filters, row actions, and empty states. Usage figures shown in the list are defined in US-BIL-PRO-006. |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin, Support (read-only) |
| Priority | P0 |
| Source Basis | Baseline US-BIL-PRO-002 step 1 and US-BIL-PRO-006 steps 1–2 and 7; Backoffice prototype `/promo-codes`. |
| Change vs baseline | New story. The baseline assumed a list existed but did not specify it. |

## Description

As an authorized Backoffice Promo Admin, I want one list of every promo code with its status, discount, validity, Stripe state, and usage, that I can search and filter, so that I can find a code and act on it without opening Stripe.

## Business Goal

Make the promo catalogue scannable and actionable so that operators can answer "what is live, what is broken, and what did it cost" in one screen.

## Primary Path

1. Open Backoffice > Billing > Promo Codes from the sidebar.
2. The page shows the title, a one-line explanation, and a Create promo code action.
3. The page shows four summary tiles (US-BIL-PRO-006).
4. The table lists every promo code, newest first, with: code and internal name, target type, discount, validity range, status, Stripe sync status, successful uses, total discount, and row actions.
5. Type in the search field to filter by code or internal name.
6. Choose a status and/or a target type to narrow the list.
7. Select a row, or its View action, to open the promo detail (US-BIL-PRO-011).

## Alternative Paths

- **ALT(1) — No Matches:** Search and filters return nothing; show an empty message with a Clear filters action that resets all three controls.
- **ALT(2) — No Promo Codes Yet:** Show an empty state that explains what promo codes are and offers Create promo code.
- **ALT(3) — Draft Row:** A draft shows "Untitled draft" when it has no name, validity "Not set" when dates are missing, Stripe "Disabled", and a Continue action that reopens the wizard (US-BIL-PRO-010).
- **ALT(4) — Sync Failed Row:** Shows status Sync failed and a Retry sync action in the row (US-BIL-PRO-012).
- **ALT(5) — Inactive Row Inside Validity:** Shows a Reactivate action in the row (US-BIL-PRO-002).
- **ALT(6) — Message After an Action:** After create, save draft, deactivate, reactivate, or retry, a dismissible confirmation banner is shown at the top of the list or detail.
- **ALT(7) — Read-only Role:** Support sees the list and View only; Create and mutating row actions are hidden.
- **ALT(8) — Unauthorized:** A user without promo view permission cannot open the page and is denied server-side.
- **ALT(9) — Large List:** The table is paginated; search and filters apply across all pages, not only the current one.

## Functional Requirements

- The system must provide a Promo Codes entry under Billing in the Backoffice navigation.
- The system must list every promo code in every status, including Draft, Inactive, and Expired.
- The system must show per row: code, internal name, target type, discount label, validity range, status, Stripe sync status, successful uses, and total discount.
- The system must format the discount as "{n}% off", "{amount} off", or "100% off".
- The system must search case-insensitively on code and internal name.
- The system must filter by status (Active, Scheduled, Inactive, Expired, Draft, Sync failed) and by target type (Plan, Add-on, Renewal).
- The system must combine search and both filters with AND.
- The system must offer row actions according to status and permission: View; Continue for drafts; Reactivate for inactive promos inside validity; Retry sync for sync-failed promos.
- The system must open the promo detail when a row is selected, without triggering a row action button.
- The system must show an explicit empty state with Clear filters when nothing matches.
- The system must sort by creation time, newest first, by default.
- The system must show status with a text label and an indicator, never by colour alone.
- The system must paginate server-side when the list exceeds one page.

## Nonfunctional Requirements

- The list must load within the Backoffice page performance budget and remain usable at 1,000+ promo codes.
- Search must respond without a full page reload.
- The table must scroll horizontally inside its container on narrow screens, without breaking the page layout.
- All controls must be keyboard reachable and labelled for assistive technology.
- List access must be permission-checked server-side.

## Validations & Limitations

- Search matches code and internal name only, not description or customer label.
- Column sorting, bulk actions, and saved filter views are out of scope for R1.
- Date-range filtering of redemptions belongs to US-BIL-PRO-006.
- Filters reset when the page is reloaded.

## Acceptance Criteria

- **AC(1) — All Statuses Listed:** Given promo codes in Active, Scheduled, Inactive, Expired, Draft, and Sync failed states, When the list loads with no filters, Then all are shown.
- **AC(2) — Search by Code:** Given a promo AUTUMN26, When the admin types "autumn", Then AUTUMN26 is shown and non-matching codes are hidden.
- **AC(3) — Search by Internal Name:** Given a promo named "IDX Core launch offer", When the admin types "launch", Then that promo is shown.
- **AC(4) — Combined Filters:** Given status = Active and target type = Add-on, When applied, Then only active add-on promos are listed.
- **AC(5) — Empty Result:** Given no promo matches, When the list renders, Then "No promo codes match these filters." is shown with Clear filters, and using it restores the full list.
- **AC(6) — Row Opens Detail:** Given a non-draft row, When it is selected, Then the promo detail opens.
- **AC(7) — Draft Opens Wizard:** Given a draft row, When Continue is chosen, Then the wizard opens with the saved values.
- **AC(8) — Action by Status:** Given a sync-failed promo and an inactive promo inside validity, When the list renders, Then the first offers Retry sync and the second offers Reactivate.
- **AC(9) — Read-only Role:** Given a Support user, When the list renders, Then Create, Retry sync, Reactivate, and Continue are not available.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Page subtitle | Controlled discounts for plans, add-ons and renewals, synced with Stripe. One successful use per workspace. |
| No matches | No promo codes match these filters. Clear filters |
| Draft without a name | Untitled draft |
| Draft without dates | Not set |
| Unauthorized | You do not have permission to view promo codes. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| search_query | String | Optional | Editable | Backoffice | Matches code and name, case-insensitive |
| status_filter | Enum | Optional | Editable | Backoffice | all / Active / Scheduled / Inactive / Expired / Draft / Sync failed |
| target_type_filter | Enum | Optional | Editable | Backoffice | all / PLAN / ADD_ON / RENEWAL |
| page / page_size | Integer | Optional | Editable | Backoffice | Server-side pagination |
| code, name | String | Required | Read-only | Promo | Row identity |
| target_type | Enum | Required | Read-only | Promo | Plan / Add-on / Renewal |
| discount_label | String | Required | Read-only | Derived | From mode and value |
| start_at, end_at | DateTime (UTC) | Conditional | Read-only | Promo | Validity range |
| status | Enum | Required | Read-only | Derived | See status model |
| stripe_sync_status | Enum | Required | Read-only | Promo | Disabled / Pending / Synced / Failed |
| successful_usage_count | Integer | Required | Read-only | US-BIL-PRO-006 | Finalized redemptions |
| total_discount | Money | Required | Read-only | US-BIL-PRO-006 | Applied discount total |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | View, create, row actions | Platform | Server-side permission |
| Backoffice Finance/Ops | Same if granted | Platform | — |
| Support | View and open detail | Authorized scope | No create or mutation |
| Workspace users | None | — | No Backoffice access |

## Dependencies

- US-BIL-PRO-001 promo records and status model.
- US-BIL-PRO-006 usage figures.
- US-BIL-PRO-002, 010, 011, and 012 for the row actions' targets.
- Backoffice navigation and RBAC.

## Risks / Compliance Considerations

- Hiding inactive or expired promos would break auditability; every status stays listed.
- Client-side-only filtering would fail at scale and could expose records the role should not see.

## Reflection / Impact Analysis

The list is the entry point to every other Backoffice promo story. Specifying it explicitly removes the assumption in the baseline that it would simply exist.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — needs only promo records. |
| Negotiable | Yes — columns and filter set are negotiable. |
| Valuable | Yes — the only way to find and act on a code. |
| Estimable | Yes — columns, filters, and actions are enumerated. |
| Small | Yes — usage math and detail page are separate. |
| Testable | Yes — each filter and action has a criterion. |

## Definition of Done

- List, search, and both filters are implemented with server-side pagination.
- Row actions follow status and permission.
- Empty and no-data states are implemented.
- Keyboard and screen-reader checks pass.
- Permission checks are enforced server-side.


---

# US-BIL-PRO-008 — Guide Promo Creation Through a Three-Step Wizard with Live Preview

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing / Create Promo Code |
| Story Split Context | Split story 8 of 16. New. Owns the creation experience: steps, navigation, per-step validation, guidance text, live preview, summary panel, review, and pre-flight checks. The create contract and Stripe sync are US-BIL-PRO-001. |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin |
| Priority | P0 |
| Source Basis | Baseline US-BIL-PRO-001 step 8 ("review a calculated preview"); approved Create Promo Code screens; Backoffice prototype `/promo-codes/new`. |
| Change vs baseline | New story. The baseline described fields and validation but not the guided flow, the preview, or the explanatory text. |

## Description

As an authorized Backoffice Promo Admin, I want promo creation split into three guided steps with a live preview and a running summary, so that I understand exactly what the code will do before it is created and I cannot submit an incomplete configuration.

## Business Goal

Reduce configuration mistakes and support questions by showing the financial effect and the governing rules while the promo is being defined, not after.

## Primary Path

1. Choose Create promo code. The wizard opens on step 1 of 3 with a step indicator and the actions Cancel, Save draft, and Continue.
2. **Step 1 — Basic info & discount.** Enter promo identity (code, internal name, customer label, notes). Choose target type and discount mode with segmented controls; each choice shows a one-line explanation of what it discounts. Enter the discount value.
3. Step 1 shows a live preview: the selected item's price, the promo discount, and the total, plus the rules that always apply.
4. Choose Continue. Step 1 is validated; errors appear under their fields and the step does not advance until they are fixed.
5. **Step 2 — Eligibility & validity.** Select eligible plans or add-ons as chips with prices. Choose the redemption limit. Set the validity start and end, in UTC.
6. Choose Continue. Step 2 is validated in the same way.
7. **Step 3 — Review & create.** Review three read-only sections (Promo overview, Discount & scope, Validity & redemption rules), each with an Edit link to its step, and the Pre-flight checks.
8. Throughout, a summary panel shows the code, label, discount badge, discount details, scope and validity, an example billing preview, and what happens at Stripe.
9. Choose Create promo code. The button shows a syncing state and all actions are disabled until the result returns (US-BIL-PRO-001).

## Alternative Paths

- **ALT(1) — Go Back:** Back, a completed step in the indicator, or an Edit link returns to an earlier step with values kept and errors cleared.
- **ALT(2) — Jump Forward:** Selecting a later step validates every step in between and stops at the first one with errors.
- **ALT(3) — Target Type Changed:** Changing the target type clears the selected scope, because plans and add-ons are different catalogues.
- **ALT(4) — Full Discount:** The discount value field is hidden and the explanation states that an invoice is still created.
- **ALT(5) — Fixed Amount:** The currency field is enabled and the hint states that the discount is capped at the eligible subtotal.
- **ALT(6) — Renewal Target:** Step 1 states that the discount covers the total renewal invoice. Step 2 states that plans decide who qualifies while the discount covers plan, add-ons, and extra seats, and warns that renewal promos are revalidated at charge time. The preview adds an example add-on line and a renewal subtotal.
- **ALT(7) — Preview Item Outside Scope:** If the admin previews an item that is not in the selected scope, the preview shows no discount and states that the code would be rejected for that purchase.
- **ALT(8) — Preview Capped:** If a fixed amount exceeds the previewed subtotal, the preview shows the capped discount and says so.
- **ALT(9) — Cancel:** Returns to the list. Nothing is saved and nothing is sent to Stripe.
- **ALT(10) — Create With Errors:** If any step is invalid when Create is chosen, the wizard returns to the first invalid step and shows its errors.
- **ALT(11) — Future Start:** Review shows "Status after creation: Scheduled"; otherwise Active.
- **ALT(12) — Pre-flight Warning:** A warning check (US-BIL-PRO-013) is shown in amber and does not block creation.

## Functional Requirements

- The system must present creation as three ordered steps with a step indicator showing done, current, and upcoming states.
- The system must validate the current step on Continue and show each error under its field.
- The system must clear a field's error when the admin edits that field.
- The system must keep entered values when moving between steps.
- The system must normalize the code as it is typed: uppercase, letters, digits, and hyphens only, maximum 24 characters.
- The system must show a character counter for the description (maximum 500).
- The system must explain each target type and discount mode in one line next to the control.
- The system must hide the discount value for Full discount and enable currency only for Fixed amount.
- The system must show a live preview that recalculates on every change, with a selector for the previewed item.
- The system must show these rules beside the preview at all times: one promo code per invoice; one successful use per workspace; validating never consumes a code and neither does a failed payment; the discount applies to eligible line items only, before tax.
- The system must show eligible items as selectable chips with their catalogue price, driven by the catalogue and the target type.
- The system must state in step 2 that one use per workspace is always on and how it is keyed.
- The system must state that all validity times are UTC.
- The system must show a summary panel on every step that reflects the current values, including "not set" states.
- The system must show a review step with Edit links and these pre-flight checks: code is unique; discount value is valid; eligible scope is configured; validity dates are correct; no stacking; audit logging enabled.
- The system must state on review that the discount applies only to subscription charges and does not affect CRM activation, IDX access, or MLS requirements.
- The system must explain when the Stripe objects are created and what happens next.
- The system must disable all actions and show a syncing label while creation is in progress.
- The system must re-run every validation server-side on submission; the wizard is guidance, not the control.

## Nonfunctional Requirements

- Preview and summary must update without perceptible delay and without server round trips.
- The wizard must be fully usable by keyboard; segmented controls and chips must expose their selected state to assistive technology.
- Errors must be announced and never conveyed by colour alone.
- The layout must remain usable at tablet width; the summary moves below the form on narrow screens.
- Preview prices must come from the catalogue, never from values hardcoded in the page.

## Validations & Limitations

- The preview is illustrative. It uses one unit of one catalogue item at list price and does not model quantity, annual billing, or grandfathered prices.
- The renewal preview's add-on line is an example; each workspace's own add-ons and seats are used at renewal.
- Unsaved wizard state is lost if the page is closed, unless saved as a draft (US-BIL-PRO-010).
- Client-side checks are a convenience; the server decides.

## Acceptance Criteria

- **AC(1) — Step Validation:** Given step 1 with an empty code, name, and label, When Continue is chosen, Then the wizard stays on step 1 and shows an error under each of the three fields.
- **AC(2) — Error Clears on Edit:** Given an error under the code field, When the admin types in it, Then that error is removed.
- **AC(3) — Values Kept:** Given step 1 is complete, When the admin goes to step 2 and back, Then every step 1 value is unchanged.
- **AC(4) — Target Change Clears Scope:** Given Growth is selected for a Plan target, When the target changes to Add-on, Then no item is selected and add-ons are offered.
- **AC(5) — Live Preview:** Given a 20% Plan promo previewed on Growth at $179.00, When the value is typed, Then the preview shows discount −$35.80 and total $143.20.
- **AC(6) — Full Discount Hides Value:** Given Full discount is selected, When step 1 renders, Then the discount value field is not shown and the preview total for the eligible item is $0.00.
- **AC(7) — Renewal Guidance:** Given a Renewal target, When step 2 renders, Then only plans can be selected and the page states that the discount covers the whole renewal invoice.
- **AC(8) — Preview Outside Scope:** Given scope = Growth and the preview item = Solo, When the preview renders, Then the discount is $0.00 and the page states that the code would be rejected for this purchase.
- **AC(9) — Review Reflects Input:** Given steps 1 and 2 are valid, When step 3 renders, Then every entered value is shown, all six pre-flight checks pass, and Create promo code is enabled.
- **AC(10) — Jump Forward Blocked:** Given step 1 is invalid, When the admin selects step 3 in the indicator, Then the wizard stays on step 1 and shows its errors.
- **AC(11) — Syncing State:** Given Create promo code is chosen, When the request is in flight, Then the button reads "Syncing with Stripe…" and Cancel, Save draft, and Back are disabled.
- **AC(12) — Cancel Saves Nothing:** Given a partly completed wizard, When Cancel is chosen, Then no promo or draft exists.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Page subtitle | Configure a controlled discount for plans, add-ons or renewals and sync it with Stripe. |
| Code hint | Uppercase letters, numbers and hyphens. Must be unique. |
| Name / label hints | Only operators see this name. · Shown at checkout and on the invoice. |
| Target = Plan | Discounts the base plan line only. |
| Target = Add-on | Discounts the selected add-on line only. |
| Target = Renewal | Discounts the total renewal invoice: plan, add-ons and extra seats. Revalidated at the renewal charge. |
| Mode = Percentage / Fixed | Calculated on the eligible pre-tax subtotal. |
| Mode = Full discount | 100% off the eligible subtotal. An invoice is still created as evidence. |
| Value hint, percentage | Greater than 0 and up to 100. |
| Value hint, fixed | Capped at the eligible subtotal — never a negative charge. |
| Currency hint | Used for fixed-amount discounts. Billing currency is USD. |
| Preview outside scope | {item} is outside the eligible scope, so the code would be rejected for this purchase. |
| Preview capped | The fixed amount is larger than this subtotal, so the discount is capped at the subtotal. |
| Renewal preview | Renewal promos discount everything on the renewal invoice. The add-on line is only an example; each workspace's own add-ons and seats are used. |
| Scope hint | Scope is required. A promo with no selected {plan / add-on} cannot be created. |
| Renewal scope note | You pick plans, but the discount covers the whole renewal invoice. The plan decides which workspaces qualify. The discount is then calculated on their total upcoming renewal: base plan plus every active add-on and extra seat. You do not select add-ons separately. |
| One per workspace | One per workspace is always on. It is keyed by workspace, not by user or email, and only a finalized invoice counts as a use. |
| Validity heading | When the code becomes active and when it expires. All times are UTC. |
| Start / end hints | A future start creates the code as Scheduled. · The code expires automatically at this time. |
| Renewal validity warning | Renewal promos are revalidated at the actual renewal charge. If the code ends before a workspace's renewal date, the customer is told it will not apply. |
| Review note | This discount only applies to subscription charges. It does not affect CRM activation, IDX access or MLS requirements. |
| Pre-flight heading | Re-run on the server when you create the code. |
| Stripe sync note | The coupon and promotion code are created in Stripe when you finish step 3. The code is not redeemable until that sync succeeds. |
| What happens next | The promo code is created in ListaCRM and Stripe. · Creation is recorded in the audit log. · Customers can redeem it inside the validity window. |
| Creating | Syncing with Stripe… |

Field error messages are listed in US-BIL-PRO-001.

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| current_step | Integer 1–3 | Required | UI state | Backoffice | Not persisted |
| step_errors | Map<field, message> | Optional | UI state | Backoffice | Cleared per field on edit |
| preview_item_id | String | Optional | Editable | Backoffice | Defaults to the first selected item |
| preview_original / discount / final | Money | Derived | Read-only | Catalogue + form | Illustrative only |
| capped_flag / in_scope_flag | Boolean | Derived | Read-only | Form | Drives preview messages |
| preflight_checks | Array<{title, state, detail}> | Derived | Read-only | Form + server | state: ok / warning / fail |
| status_after_creation | Enum | Derived | Read-only | Form | Active / Scheduled |
| is_submitting | Boolean | Required | UI state | Backoffice | Disables all actions |

All promo fields are defined in US-BIL-PRO-001.

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | Use the wizard | Platform | Server re-validates on submit |
| Backoffice Finance/Ops | Same if granted | Platform | — |
| Support | No access | — | Create is hidden and denied server-side |

## Dependencies

- US-BIL-PRO-001 create contract and error messages.
- Commercial catalogue for item names and prices.
- US-BIL-PRO-009, 010, 013, and 014, which plug into steps 1–3.

## Risks / Compliance Considerations

- An illustrative preview can be mistaken for a quote; it is labelled as an example.
- Client-only validation would be a control gap; server re-validation is mandatory.
- Guidance text must stay in step with the billing rules; changes to either need a paired review.

## Reflection / Impact Analysis

Most promo mistakes are scope and value mistakes made by a person filling in a form. Showing the consequence and the rule at the moment of choice is cheaper than detecting leakage afterwards.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — presentation layer over the create contract. |
| Negotiable | Yes — step grouping, wording, and layout are negotiable. |
| Valuable | Yes — fewer misconfigured promos. |
| Estimable | Yes — steps, messages, and states are enumerated. |
| Small | Moderate — may be split per step if needed. |
| Testable | Yes — each state has an observable outcome. |

## Definition of Done

- Three steps with validation, navigation, and value retention are implemented.
- Live preview and summary recalculate for every target type and discount mode.
- All guidance messages above are present and reviewed by Product.
- Review step and pre-flight checks are implemented.
- Keyboard and screen-reader checks pass.
- Server re-validation is verified by submitting an invalid payload directly.


---

# US-BIL-PRO-009 — Check Promo Code Availability Before Submission

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing / Create Promo Code |
| Story Split Context | Split story 9 of 16. New. Owns the on-demand uniqueness check on the promo code field in step 1 of the wizard. Uniqueness enforcement at submission stays in US-BIL-PRO-001. |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin |
| Priority | P1 |
| Source Basis | Product request during prototype review; Backoffice prototype `/promo-codes/new`. |
| Change vs baseline | New story. The baseline checked uniqueness only at submission. |

## Description

As an authorized Backoffice Promo Admin, I want to check whether a promo code is available as soon as I type it, so that I do not complete the whole form only to learn at the end that the code is already taken.

## Business Goal

Remove wasted effort and late failures in promo creation, especially when a campaign code has been agreed with Marketing in advance.

## Primary Path

1. On step 1 of the wizard, type a promo code. It is normalized to uppercase as typed.
2. Choose Check availability, or press Enter in the code field.
3. The button shows a checking state and is disabled while the request runs.
4. The system checks the normalized code against every existing promo code.
5. If the code is free, a success message appears under the field.
6. Continue filling in the form.

## Alternative Paths

- **ALT(1) — Code Taken:** The field is marked invalid and a message states that the code already exists. Nothing is created; the admin can edit and check again.
- **ALT(2) — Code Edited After a Check:** The previous result is cleared immediately. No availability state is shown until the next check or submission.
- **ALT(3) — Empty Field:** The action is disabled.
- **ALT(4) — Taken Between Check and Submit:** Another admin creates the same code after an available result. Submission still blocks creation as a duplicate; the check never reserves the code.
- **ALT(5) — Check Fails:** On a network or server error, a neutral message says the check could not be completed. The form is not blocked; submission will still validate.
- **ALT(6) — Editing a Draft:** The draft's own code is treated as available.
- **ALT(7) — Stale Response:** If the code changes while a check is in flight, the late response is discarded.
- **ALT(8) — Unauthorized:** A user without promo-management permission is denied server-side.

## Functional Requirements

- The system must provide a Check availability action next to the promo code field.
- The system must run the check against the case-normalized code across every status, including Draft, Inactive, and Expired.
- The system must perform the check server-side and require promo-management permission.
- The system must return only available or taken, and must not reveal any detail of the existing promo.
- The system must not create, reserve, or lock a code, and must not call Stripe.
- The system must clear the displayed result whenever the code value changes.
- The system must disable the action while the field is empty and while a check is in progress.
- The system must trigger the same check when Enter is pressed in the code field, without submitting the form.
- The system must discard a response that does not match the current field value.
- The system must exclude the promo being edited when the wizard was opened from a draft.
- The system must re-validate uniqueness at submission regardless of any earlier check.
- The system must announce the result to assistive technology.

## Nonfunctional Requirements

- The check should return within 500 ms at p95.
- The endpoint must be rate limited per actor to prevent code enumeration.
- The result must not rely on colour alone; it carries a text message and an icon or symbol.

## Validations & Limitations

- The result is advisory. Only submission guarantees uniqueness.
- The check is manual; automatic checking while typing is out of scope for R1.
- The check validates uniqueness only, not format; format is constrained as the admin types.

## Acceptance Criteria

- **AC(1) — Available Code:** Given no promo has the normalized code ALILISTA2026, When the admin chooses Check availability, Then "✓ ALILISTA2026 is available." is shown and no record is created.
- **AC(2) — Taken Code:** Given a promo AUTUMN26 exists, When the admin enters "autumn26" and checks, Then "AUTUMN26 already exists. Use a different code." is shown and the field is marked invalid.
- **AC(3) — Result Cleared on Edit:** Given an available result is shown, When any character of the code changes, Then the result is removed and the default hint returns.
- **AC(4) — Check Does Not Reserve:** Given an available result and another admin then creates the same code, When the first admin submits, Then creation is blocked as a duplicate.
- **AC(5) — Disabled When Empty:** Given the code field is empty, When step 1 renders, Then Check availability is disabled.
- **AC(6) — In-Flight State:** Given a check is running, When the button is viewed, Then it reads "Checking…" and cannot be activated again.
- **AC(7) — Draft Code Counts as Taken:** Given a draft holds WINTER26, When a different admin checks WINTER26 in a new wizard, Then it is reported as taken.
- **AC(8) — Own Draft Is Available:** Given the wizard was opened from the draft holding WINTER26, When the admin checks WINTER26, Then it is reported as available.
- **AC(9) — Enter Does Not Submit:** Given focus is in the code field, When Enter is pressed, Then the check runs and the wizard does not advance.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Default hint | Uppercase letters, numbers and hyphens. Must be unique. |
| Action label | Check availability |
| In progress | Checking… |
| Available | ✓ {code} is available. |
| Taken | {code} already exists. Use a different code. |
| Check failed | Availability could not be checked. You can continue; the code is verified again when you create it. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| code | String(24) | Required | Editable | Backoffice | Normalized before the check |
| exclude_promo_code_id | UUID | Optional | Read-only | Wizard | Set when editing a draft |
| availability_state | Enum | Required | UI state | Backoffice | none / checking / available / taken / error |
| available | Boolean | Required | Read-only | API response | The only data returned |
| checked_code | String | Required | Read-only | API response | Used to discard stale responses |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | Check availability | Platform | Rate limited |
| Backoffice Finance/Ops | Same if granted | Platform | Rate limited |
| Support | None | — | Denied server-side |

## Dependencies

- US-BIL-PRO-001 uniqueness rule and US-BIL-PRO-008 wizard step 1.
- US-BIL-PRO-010 if drafts reserve codes (OD-4).

## Risks / Compliance Considerations

- The endpoint could be used to enumerate existing codes; rate limiting and a boolean-only response limit exposure.
- An "available" result can be read as a reservation; the copy and ALT(4) make clear it is not.

## Reflection / Impact Analysis

A small convenience that removes the most frustrating failure in the flow. It deliberately adds no reservation, so it introduces no new state to clean up.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — one endpoint and one control. |
| Negotiable | Yes — manual versus automatic checking is negotiable. |
| Valuable | Yes — avoids late duplicate failures. |
| Estimable | Yes — small and bounded. |
| Small | Yes. |
| Testable | Yes — each state has a criterion. |

## Definition of Done

- Endpoint is implemented, permission-checked, and rate limited.
- Button states (disabled, checking, result) are implemented.
- Results clear on edit and stale responses are discarded.
- Submission still enforces uniqueness, verified by a race test.
- Result is announced to screen readers.


---

# US-BIL-PRO-010 — Save and Resume a Promo Code Draft

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing / Create Promo Code |
| Story Split Context | Split story 10 of 16. New. Owns saving an unfinished promo as a draft, listing it, resuming it, and discarding it. Creating the promo from a draft follows US-BIL-PRO-001. |
| Primary Persona | Authorized Backoffice Promo Admin |
| Supporting Personas | Finance/Ops Admin |
| Priority | P2 |
| Source Basis | Approved Create Promo Code screens (Save Draft action, Draft status); Backoffice prototype. |
| Change vs baseline | New story and a new Draft status. Subject to OD-3 and OD-4. |

## Description

As an authorized Backoffice Promo Admin, I want to save an unfinished promo code as a draft and continue it later, so that I can prepare a campaign in advance or wait for missing details without losing my work.

## Business Goal

Let campaigns be prepared ahead of approval without creating anything redeemable or anything in Stripe.

## Primary Path

1. In the wizard, on any step, choose Save draft.
2. The system requires a promo code and checks it is not already in use.
3. The system saves every value entered so far, without validating the remaining fields.
4. The draft is stored with status Draft and Stripe sync status Disabled. Nothing is sent to Stripe.
5. The admin returns to the list, which shows a confirmation and the draft at the top.
6. Later, choose Continue on the draft row.
7. The wizard opens on step 1 with all saved values.
8. Complete the steps and choose Create promo code. The draft becomes the created promo under US-BIL-PRO-001, keeping its identifier.

## Alternative Paths

- **ALT(1) — No Code Entered:** Save draft is blocked; the wizard returns to step 1 with a message under the code field.
- **ALT(2) — Duplicate Code:** Save draft is blocked with the duplicate message.
- **ALT(3) — Save Again:** Saving a resumed draft updates the same draft; no second draft is created.
- **ALT(4) — Incomplete Draft in the List:** A draft without a name shows "Untitled draft"; without dates it shows validity "Not set".
- **ALT(5) — Discard Draft:** An admin can delete a draft after confirming. Its code becomes available again. Only drafts can be deleted.
- **ALT(6) — Catalogue Item Retired:** If a saved plan or add-on is no longer active when the draft is resumed, it is removed from the scope and the admin is told.
- **ALT(7) — Another Admin's Draft:** Any admin with promo-management permission can resume or discard a draft; the action is audited with the actor.
- **ALT(8) — Concurrent Edit:** If two admins save the same draft, the stale save is rejected by version check.
- **ALT(9) — Draft Never Completed:** A draft has no expiry in R1 and stays until created or discarded.

## Functional Requirements

- The system must offer Save draft on every wizard step.
- The system must require only a valid, unique promo code to save a draft.
- The system must persist all entered values, including partially completed ones.
- The system must give a draft status Draft and Stripe sync status Disabled, and must not call Stripe.
- The system must never treat a draft as redeemable.
- The system must reserve the draft's code: uniqueness and availability checks treat it as taken (OD-4).
- The system must list drafts in the promo list with a Continue action.
- The system must reopen the wizard on step 1 with the saved values.
- The system must update the existing draft on subsequent saves.
- The system must create the promo from the draft using the full validation of US-BIL-PRO-001, keeping the same promo identifier.
- The system must allow authorized admins to discard a draft after confirmation.
- The system must audit draft save, update, discard, and conversion.

## Nonfunctional Requirements

- Saving a draft must be idempotent.
- Draft data must be stored server-side, not only in the browser.
- Draft operations must be permission-checked server-side.

## Validations & Limitations

- Only the code is validated when saving a draft; everything else is validated at creation.
- Drafts are excluded from usage figures and from the Active and Scheduled counts.
- Autosave is out of scope for R1; unsaved wizard changes are lost when the page is closed.
- Drafts cannot be deactivated, reactivated, or synced.

## Acceptance Criteria

- **AC(1) — Draft Saved:** Given a wizard with only the code WINTER26 entered, When Save draft is chosen, Then a draft exists with status Draft and sync status Disabled, and Stripe was not called.
- **AC(2) — Code Required:** Given an empty code, When Save draft is chosen, Then nothing is saved and "Enter a promo code before saving a draft." is shown on step 1.
- **AC(3) — Duplicate Blocked:** Given AUTUMN26 exists, When a draft is saved with that code, Then nothing is saved and the duplicate message is shown.
- **AC(4) — Resume Restores Values:** Given a draft saved from step 2 with a target type, value, and two plans, When Continue is chosen, Then the wizard shows the same values.
- **AC(5) — No Duplicate Draft:** Given a resumed draft, When Save draft is chosen again, Then the list still contains exactly one draft for that code.
- **AC(6) — Draft Not Redeemable:** Given a draft with a start date in the past, When a workspace applies its code at checkout, Then the code is rejected as invalid or unavailable.
- **AC(7) — Conversion Validates Fully:** Given a draft without an end date, When Create promo code is chosen, Then creation is blocked with the validity error and the draft is unchanged.
- **AC(8) — Conversion Keeps Identity:** Given a complete draft, When it is created, Then the list shows one promo for that code with status Active or Scheduled and no remaining draft.
- **AC(9) — Discard Frees the Code:** Given a draft WINTER26, When it is discarded, Then it no longer appears in the list and WINTER26 is reported as available.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Draft saved | Draft {code} saved. It is not redeemable until it is created and synced with Stripe. |
| Missing code | Enter a promo code before saving a draft. |
| Duplicate code | This promo code already exists. Use a different code. |
| Draft without a name | Untitled draft |
| Draft without dates | Not set |
| Discard confirmation | Discard draft {code}? This cannot be undone. |
| Draft discarded | Draft {code} was discarded. |
| Retired item removed | {item} is no longer available and was removed from this draft. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| promo_code_id | UUID | Required | Read-only | ListaCRM | Kept when the draft is created |
| code | String(24) | Required | Editable | Backoffice | Unique; the only required field for a draft |
| draft_payload | Object | Required | Editable | Backoffice | All wizard values, complete or not |
| status | Enum | Required | Derived | System | Draft |
| stripe_sync_status | Enum | Required | Read-only | System | Disabled |
| version | Integer | Required | Read-only | System | Optimistic concurrency |
| saved_by_user_id / saved_at | UUID / DateTime | Required | Read-only | Auth / System | Audit |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | Save, resume, discard, create from draft | Platform | Server-side permission |
| Backoffice Finance/Ops | Same if granted | Platform | — |
| Support | View drafts in the list | Authorized scope | Cannot resume or discard |

## Dependencies

- US-BIL-PRO-001 and 008.
- US-BIL-PRO-007 for the draft row and US-BIL-PRO-009 for code reservation.

## Risks / Compliance Considerations

- Abandoned drafts can hold campaign codes indefinitely; a retention rule may be needed after R1.
- A draft must never leak into redemption; status precedence puts Draft first.

## Reflection / Impact Analysis

Drafts add a status and a small amount of lifecycle, but they keep unfinished configuration out of Stripe entirely. The story is isolated enough to defer without affecting the rest of the pack.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — can ship after the core create flow. |
| Negotiable | Yes — reservation of the code and retention are open decisions. |
| Valuable | Yes — supports campaign preparation. |
| Estimable | Yes. |
| Small | Yes. |
| Testable | Yes. |

## Definition of Done

- Save, resume, update, discard, and create-from-draft are implemented server-side.
- Drafts never reach Stripe and are never redeemable, verified by tests.
- Draft rows and their incomplete states appear in the list.
- All draft actions are audited.


---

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


---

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


---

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


---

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


---

# US-BIL-PRO-015 — Search and Filter Redemptions on the Promo Code Detail Page

| Field | Value |
|---|---|
| Epic | Billing, Plans & Commercial Governance |
| Feature | Promo Codes & Discount Governance |
| Module | Backoffice Dashboard / Billing / Promo Code Detail |
| Story Split Context | Split story 15 of 16. New. Owns finding redemptions inside one promo code: search by workspace or redeeming admin, filter by workspace plan, and filter by redemption date range. The redemption figures and table are US-BIL-PRO-006; the page shell is US-BIL-PRO-011. |
| Primary Persona | Authorized Backoffice Promo Admin / Finance/Ops |
| Supporting Personas | Support (read-only, for billing investigations) |
| Priority | P1 |
| Source Basis | Product request during prototype review; baseline US-BIL-PRO-006 step 7 ("filter or search by promo, workspace, date range"); Backoffice prototype `/promo-codes/:id`. |
| Change vs baseline | New story. The baseline named filtering in one line without behaviour. Adds the redeeming admin's name and email and the workspace plan to each redemption row. |

## Description

As an authorized Backoffice Promo Admin, I want to search a promo code's redemptions by workspace or by the admin who redeemed it, and filter them by plan and by date range, so that I can answer a billing question about one customer or one period without reading the whole list.

## Business Goal

Cut the time to investigate a promo-related billing query and make period and plan breakdowns of a campaign available without an export.

## Primary Path

1. Open a promo code that has redemptions.
2. The Redemptions section shows a search field, a Plan filter, a "Redeemed from" date, a "Redeemed to" date, and a Clear filters action.
3. Each redemption row shows the workspace name, workspace ID and plan, and the name and email of the admin who redeemed the code.
4. Type in the search field. The table narrows to rows whose workspace name, workspace ID, admin name, or admin email contains the text.
5. Choose a plan. The table narrows to redemptions made by workspaces on that plan.
6. Set a from date, a to date, or both. The table narrows to redemptions made in that range.
7. A counter shows how many redemptions are shown out of the total.
8. The table's totals row recalculates for the rows shown.
9. Choose Clear filters to return to the full list.

## Alternative Paths

- **ALT(1) — No Match:** Nothing matches; the table is replaced by a message with a Clear filters action. The summary tiles are unchanged.
- **ALT(2) — Combined Filters:** Search, plan, and dates are combined with AND.
- **ALT(3) — Open-Ended Range:** Only a from date, or only a to date, is set; the other side is unbounded.
- **ALT(4) — Invalid Range:** The to date is before the from date; an error is shown under the filters and no rows are shown until it is corrected.
- **ALT(5) — No Redemptions:** The promo has no redemptions; the search and filters are not shown, only the empty message.
- **ALT(6) — Plan Changed Since Redemption:** The plan filter and the row use the workspace's plan at the time of redemption, not its current plan.
- **ALT(7) — Admin Left the Workspace:** The row keeps the name and email recorded at redemption.
- **ALT(8) — Add-on or Renewal Promo:** The plan filter still applies, because it filters on the workspace's plan, not on the item purchased.
- **ALT(9) — Navigating to Another Promo:** Filters reset.
- **ALT(10) — Role Without PII Access:** A role without permission to view workspace user identity sees the admin column masked and cannot search by name or email.
- **ALT(11) — Large History:** Search and filters run server-side across all pages of redemptions, not only the loaded page.

## Functional Requirements

- The system must show search and filter controls on the Redemptions section when the promo has at least one redemption.
- The system must search case-insensitively, by partial match, on workspace name, workspace ID, redeeming admin name, and redeeming admin email.
- The system must filter by workspace plan, offering All plans and each catalogue plan.
- The system must filter by redemption date with an inclusive from date and an inclusive to date, evaluated in UTC.
- The system must allow either date to be empty.
- The system must combine all active criteria with AND.
- The system must reject a to date earlier than the from date with an inline error.
- The system must show "Showing {n} of {total} redemptions".
- The system must recalculate the table's totals row (original, discount, final) for the rows shown and label it "{n} of {total}" when a filter is active.
- The system must keep the summary tiles (Successful uses, Total discount, Billed after discount, Failed attempts) on whole-promo figures regardless of filters, and say so next to the filters.
- The system must show an explicit no-match state with Clear filters.
- The system must provide a Clear filters action that is disabled when no filter is active.
- The system must show, on each redemption row, the workspace plan at redemption and the redeeming admin's name and email.
- The system must store the redeeming admin's display name and email, and the workspace plan, in the redemption snapshot.
- The system must reset filters when a different promo is opened.
- The system must apply search and filters server-side when redemptions are paginated.
- The system must enforce permission to view admin identity server-side.

## Nonfunctional Requirements

- Results must update within 300 ms for locally loaded data and within the Backoffice API budget when server-side.
- Search input must be debounced when server-side.
- All controls must be labelled and keyboard operable; the result counter must be announced to assistive technology.
- Admin email is personal data: access must be permission-controlled and searches on it must be audit logged.
- The table must fit the page width at desktop sizes without horizontal scrolling.

## Validations & Limitations

- Filters apply to the Redemptions table only. Failed and abandoned attempts are not filtered in R1.
- Search does not cover invoice number, purchase item, or amounts.
- Dates are whole days in UTC; time-of-day filtering is out of scope.
- Filter state is not kept in the URL and is lost on reload.
- Exporting the filtered rows is out of scope here (US-BIL-PRO-006).

## Acceptance Criteria

- **AC(1) — Search by Workspace Name:** Given redemptions by Summit Brokers and four other workspaces, When the admin types "summit", Then only the Summit Brokers row is shown.
- **AC(2) — Search by Workspace ID:** Given a redemption by WS-20013, When the admin types "ws-20013", Then only that row is shown.
- **AC(3) — Search by Admin Name:** Given a redemption made by Sara Mansour, When the admin types "SARA", Then only that row is shown.
- **AC(4) — Search by Admin Email:** Given a redemption made by dina.aziz@crown-realty.example, When the admin types "crown-realty", Then only that row is shown.
- **AC(5) — Plan Filter:** Given five redemptions of which two are by Brokerage workspaces at $399 with a 20% promo, When Plan = Brokerage, Then two rows are shown, the counter reads "Showing 2 of 5 redemptions", and the totals row reads $798.00 / −$159.60 / $638.40.
- **AC(6) — Date Range:** Given redemptions on Sep 6, 14, 21, 28 and Oct 4, When from = Sep 20 and to = Sep 30, Then the Sep 21 and Sep 28 rows are shown.
- **AC(7) — Combined:** Given the same data, When Plan = Brokerage and the range is Sep 20 – Sep 30, Then only the Sep 21 Brokerage row is shown.
- **AC(8) — Tiles Unchanged:** Given any active filter, When the page is viewed, Then Successful uses, Total discount, Billed after discount, and Failed attempts show the whole-promo figures.
- **AC(9) — No Match:** Given Plan = Solo on a promo with no Solo redemptions, When the table renders, Then "No redemptions match these filters." is shown with Clear filters.
- **AC(10) — Invalid Range:** Given from = Oct 5 and to = Oct 1, When the filters are evaluated, Then the range error is shown and no rows are listed.
- **AC(11) — Clear Filters:** Given active filters, When Clear filters is chosen, Then all five rows return, the counter reads "Showing 5 of 5 redemptions", and Clear filters is disabled.
- **AC(12) — Hidden When Empty:** Given a promo with no redemptions, When its detail opens, Then no search or filter control is shown.
- **AC(13) — Plan at Redemption:** Given a workspace redeemed on Growth and later upgraded to Brokerage, When Plan = Growth, Then its redemption is shown.

## Notification / System Messages

| Trigger | Message |
|---|---|
| Search placeholder | Workspace, workspace ID, admin name or email |
| Filter labels | Search · Plan · Redeemed from · Redeemed to |
| Result counter | Showing {n} of {total} redemptions |
| Filter note | Dates are UTC. Filters apply to this table and its totals; the figures above always cover the whole promo code. |
| Totals row, filtered | Total · {n} of {total} redemptions |
| No match | No redemptions match these filters. Clear filters |
| Invalid range | The "Redeemed to" date must be on or after the "Redeemed from" date. |
| Masked identity | Hidden — you do not have permission to view workspace users. |

## Data Types (All Fields)

| Field | Type | Required / Optional | Editable / Read-only | Source | Validation / Notes |
|---|---|---|---|---|---|
| search_query | String | Optional | Editable | Backoffice | Partial, case-insensitive; 4 fields |
| plan_filter | Enum | Optional | Editable | Backoffice | all / Solo / Growth / Brokerage / Enterprise |
| redeemed_from | Date (UTC) | Optional | Editable | Backoffice | Inclusive |
| redeemed_to | Date (UTC) | Optional | Editable | Backoffice | Inclusive; ≥ redeemed_from |
| workspace_id | UUID/String | Required | Read-only | Redemption | Searchable |
| workspace_display_name | String | Required | Read-only | Tenant directory | Searchable |
| workspace_plan_at_redemption | String | Required | Read-only | Redemption snapshot | Filterable; shown on the row |
| actor_user_id | UUID | Required | Read-only | Redemption | Who redeemed |
| actor_display_name | String | Required | Read-only | Redemption snapshot | Searchable; PII |
| actor_email | String | Required | Read-only | Redemption snapshot | Searchable; PII |
| redeemed_at | DateTime (UTC) | Required | Read-only | Redemption | Date-range basis |
| filtered_count / total_count | Integer | Derived | Read-only | Query | Result counter |
| filtered_original / discount / final | Money | Derived | Read-only | Query | Totals row |

## Roles & Permissions

| Role | Capability | Scope | Restriction / Guardrail |
|---|---|---|---|
| Backoffice Promo Admin | Search and filter; view admin identity | Platform | Searches on email are audited |
| Backoffice Finance/Ops | Same if granted | Platform | — |
| Support | Search and filter for investigations if granted | Authorized scope | Read-only |
| Role without user-identity permission | Filter by plan and date | Authorized scope | Admin column masked; no name or email search |
| Workspace users | None | — | No Backoffice access |

## Dependencies

- US-BIL-PRO-006 redemptions table and totals; US-BIL-PRO-011 detail page.
- US-BIL-PRO-003 and 004 redemption snapshot, extended with admin name, admin email, and workspace plan.
- Backoffice RBAC with a workspace-user-identity permission.

## Risks / Compliance Considerations

- Admin name and email are personal data shown in a platform-wide tool; access must be scoped and audited.
- If the plan were read from the workspace's current state, past redemptions would move between plans after an upgrade and period reports would not be reproducible.
- Totals that follow filters next to tiles that do not can be misread; the note beside the filters and the "{n} of {total}" label address this.

## Reflection / Impact Analysis

A redemption list is only useful for investigation if a specific customer or period can be isolated. The story adds two snapshot fields to the redemption record; everything else is presentation over data that already exists.

## INVEST Check

| Criterion | Assessment |
|---|---|
| Independent | Yes — additive to the detail page. |
| Negotiable | Yes — which fields are searchable and whether failed attempts are filtered. |
| Valuable | Yes — faster investigations and simple breakdowns. |
| Estimable | Yes. |
| Small | Yes. |
| Testable | Yes — numeric examples for each filter. |

## Definition of Done

- Search, plan filter, and date range are implemented and combined with AND.
- Counter, filtered totals, no-match, and invalid-range states are implemented.
- Summary tiles are verified unchanged under every filter.
- Admin name, email, and plan are stored in the redemption snapshot and shown on the row.
- Identity masking is enforced server-side for roles without permission.
- Server-side filtering is used when redemptions are paginated.


---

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
