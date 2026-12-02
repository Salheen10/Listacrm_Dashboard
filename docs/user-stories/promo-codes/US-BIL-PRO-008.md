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
