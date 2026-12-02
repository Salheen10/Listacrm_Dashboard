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
