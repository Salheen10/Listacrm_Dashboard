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
