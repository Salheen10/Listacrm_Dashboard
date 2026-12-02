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
