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
