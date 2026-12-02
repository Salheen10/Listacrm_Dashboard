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
