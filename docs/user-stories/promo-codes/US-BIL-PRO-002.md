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
