// Usage tracking and audit events, from the BRD "ListaCRM Simplified Audit Log Categories" (v2):
// - Usage Tracking sheet: per-workspace counters for the last 30 days (Workspace 360 → Usage, and summed in Users & Engagement)
// - Audit Events sheet: lifecycle/status events with Category, Event, Status, Actor, Follow-up (Workspace 360 → Audit log)
// - Backoffice Display rule: high-volume usage is shown as counters, never as one audit row per email or page view.
// Everything is seeded from the workspace id, so numbers are stable between reloads.
import { TODAY, addDays, daysFrom } from './subscriptions'
import { fmtDate } from '../utils/format'

const DAY = 1440
const seeded = id => {
  let s = [...id].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0), 2166136261)
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  return { rnd, int: (a, b) => a + Math.floor(rnd() * (b - a + 1)) }
}
const clampDay = iso => (daysFrom(iso) > 0 ? TODAY : iso)
const at = (iso, h, m) => `${iso}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`

/* ---------- Categories (BRD Category Map) ---------- */
export const CATEGORIES = [
  'Workspace & Onboarding', 'Users, Roles & Seats', 'Subscription, Billing & Add-ons', 'Microsite, Domain & SSL', 'IDX / MLS & Verification',
  'Leads, Buyer Profiles & Routing', 'External Contacts', 'Deals', 'Listings', 'Activities, Tasks & Calendar', 'Email & Deliverability',
  'Drip Campaigns & Automation', 'Social Media', 'Data & Export', 'Security & Access'
]
export const LEVELS = [
  ['Success', 'Done or healthy.'], ['Pending', 'Waiting for the customer or a provider.'], ['Warning', 'Needs attention soon.'],
  ['Failed', 'Did not work. Someone should look at it.'], ['Critical', 'Customer-impacting. Act now.']
]
export const LEVEL_TONE = { Success: 'ok', Pending: 'info', Warning: 'warn', Failed: 'bad', Critical: 'bad' }
export const ACTORS = [['User', 'Someone in the workspace'], ['System', 'ListaCRM did it automatically'], ['Operator', 'A Backoffice operator'], ['Provider', 'Stripe, the email provider, the MLS or the domain provider']]

/* ---------- First-value milestones (Audit Events: Workspace Created → First Login → First Lead → First Deal) ---------- */
export function milestones(w, members = []) {
  const { int } = seeded(w.id + ':m')
  const owner = members.find(m => m.owner)
  const created = w.since
  const firstLogin = owner && owner.lastActive == null && w.onboarding.step <= 1 ? null : clampDay(addDays(created, int(0, 2)))
  const firstLead = w.onboarding.step >= 3 && firstLogin ? clampDay(addDays(firstLogin, int(1, 9))) : null
  const firstDeal = w.onboarding.step >= 4 && firstLead ? clampDay(addDays(firstLead, int(2, 18))) : null
  return { created, firstLogin, firstLead, firstDeal }
}
export const MILESTONES = [['created', 'Workspace created'], ['firstLogin', 'First login'], ['firstLead', 'First lead created'], ['firstDeal', 'First deal created']]

/* ---------- Usage counters, last 30 days (Usage Tracking sheet) ---------- */
export function usageOf(w, members = []) {
  const { rnd, int } = seeded(w.id + ':u')
  const people = members.filter(m => m.status === 'Active')
  const act30 = people.filter(m => m.lastActive != null && m.lastActive < 30 * DAY).length
  const act7 = people.filter(m => m.lastActive != null && m.lastActive < 7 * DAY).length
  const act1 = people.filter(m => m.lastActive != null && m.lastActive < DAY).length
  const lastActive = Math.min(...members.filter(m => m.lastActive != null).map(m => m.lastActive), w.lastActive ?? Infinity)
  const k = w.access === 'Cancelled' ? 0 : w.access === 'Suspended' ? 0.25 : 1 // nobody can sign in to a suspended workspace
  const n = x => Math.max(0, Math.round(x * k))
  const solo = w.type === 'Solo agent'
  const leadsCreated = w.onboarding.step >= 3 ? n(w.crm.leads * (0.05 + rnd() * 0.09)) : n(int(0, 3))
  const unassigned = solo ? 0 : Math.min(leadsCreated, n(int(0, 4)))
  const routing = !solo && rnd() < 0.55
  const autoAssigned = routing ? Math.round((leadsCreated - unassigned) * (0.4 + rnd() * 0.5)) : 0
  const buyerProfiles = rnd() < 0.6 ? Math.round(leadsCreated * (0.08 + rnd() * 0.15)) : 0
  const dealsCreated = w.onboarding.step >= 4 ? Math.max(1, Math.round(leadsCreated * (0.1 + rnd() * 0.12))) * (k ? 1 : 0) : 0
  const closedWon = Math.round(dealsCreated * (0.15 + rnd() * 0.25))
  const usesDrip = rnd() < 0.5, dripLimit = w.plan === 'Starter' ? 3 : w.plan === 'Growth' ? 10 : 25
  const dripActive = usesDrip ? n(int(1, Math.min(dripLimit, 2 + act30))) : 0
  const dripEnroll = dripActive ? n(dripActive * int(15, 90)) : 0
  const dripEmail = dripActive ? n(dripEnroll * (1.5 + rnd() * 2)) : 0
  const usesSocial = rnd() < 0.36
  const directLeads = n(act30 * int(3, 22)), directContacts = n(act30 * int(0, 8))
  const extContacts = n(int(0, 4) * Math.max(1, act30))
  // Google Ads has its own seed so adding it never shifts the other counters
  const g = seeded(w.id + ':g')
  const googleAds = g.rnd() < 0.22 ? n(g.int(1, 4)) : 0
  const delivered = dripEmail + directLeads + directContacts ? 94 + rnd() * 5 : 0
  const bounce = delivered ? Math.min(100 - delivered, 0.5 + rnd() * 3) : 0
  return {
    activeUsers: { day: act1, week: act7, month: act30, seats: w.seats.paid, users: people.length },
    lastActive: Number.isFinite(lastActive) ? lastActive : null,
    leads: { created: leadsCreated, assigned: leadsCreated - unassigned, unassigned, autoAssigned, routing, buyerProfiles, buyerMatches: Math.round(buyerProfiles * (1 + rnd() * 2.5)) },
    deals: { created: dealsCreated, closedWon, value: closedWon * int(18, 62) * 10000 },
    activities: { logged: n(act30 * int(14, 60)), tasksDone: n(act30 * int(5, 16)), tasksOverdue: n(int(0, Math.max(1, act30 * 2))) },
    listings: { manual: n(int(0, 3) * Math.max(1, act30 / 2)), mlsHealthy: rnd() > 0.07, mlsMinutes: int(4, 55) },
    email: { direct: directLeads + directContacts, directLeads, directContacts, drip: dripEmail, delivered: +delivered.toFixed(1), bounce: +bounce.toFixed(1), complaints: delivered ? +(rnd() * 0.3).toFixed(1) : 0 },
    drip: { created: dripActive ? n(int(0, dripActive)) : 0, active: dripActive, enrollments: dripEnroll, enrolledNow: Math.round(dripEnroll * (0.4 + rnd() * 0.4)), email: dripEmail, sms: dripActive && rnd() < 0.4 ? n(int(5, 80)) : 0 },
    social: { campaigns: usesSocial ? n(int(1, 5)) : 0, posts: usesSocial ? n(int(2, 22)) : 0, reconnect: usesSocial && rnd() < 0.18 },
    ads: { google: googleAds },
    contacts: { created: extContacts, linked: Math.round(extContacts * (0.8 + rnd() * 1.4)), dealPct: dealsCreated ? int(20, 85) : 0 },
    signals: { loginFailed: rnd() < 0.14, exportDone: rnd() < 0.1, calendarFailed: rnd() < 0.08 }
  }
}

// One row per feature for Users & Engagement → Feature usage (sum across workspaces + how many workspaces used it)
export const FEATURES = [
  ['Leads created', u => u.leads.created, 'Leads, Buyer Profiles & Routing', 'New leads added (Lead Created).'],
  ['Leads auto-assigned', u => u.leads.autoAssigned, 'Leads, Buyer Profiles & Routing', 'Leads assigned by Round Robin or Weighted Routing (Lead Auto-Assigned).'],
  ['Buyer profiles created', u => u.leads.buyerProfiles, 'Leads, Buyer Profiles & Routing', 'Buyer profiles created for leads (Buyer Profile).'],
  ['Buyer matches found', u => u.leads.buyerMatches, 'Leads, Buyer Profiles & Routing', 'Qualifying matches from buyer matching (Buyer Match Result).'],
  ['Deals created', u => u.deals.created, 'Deals', 'New deals in the pipeline (Deal Status Changed → Created).'],
  ['Deals closed won', u => u.deals.closedWon, 'Deals', 'Deals moved to Closed Won.'],
  ['Activities logged', u => u.activities.logged, 'Activities, Tasks & Calendar', 'Calls, notes, meetings, showings and follow-ups (CRM Activity Logged).'],
  ['Tasks completed', u => u.activities.tasksDone, 'Activities, Tasks & Calendar', 'Tasks marked complete (Task Status → Completed).'],
  ['Manual listings created', u => u.listings.manual, 'Listings', 'Listings created by hand, not synced from the MLS (Manual Listing Lifecycle).'],
  ['Direct emails sent', u => u.email.direct, 'Email & Deliverability', 'One-to-one emails sent from a lead or external contact (Direct Email).'],
  ['Drip emails sent', u => u.drip.email, 'Drip Campaigns & Automation', 'Automated emails sent by drip campaigns.'],
  ['Drip enrollments', u => u.drip.enrollments, 'Drip Campaigns & Automation', 'Leads enrolled in a drip campaign.'],
  ['Drip campaigns created', u => u.drip.created, 'Drip Campaigns & Automation', 'New drip campaigns created (Drip Campaign Status → Created).'],
  ['Social campaigns created', u => u.social.campaigns, 'Social Media', 'Social campaigns created for Meta (Facebook and Instagram) (Social Campaign Status → Created).'],
  ['Social posts published', u => u.social.posts, 'Social Media', 'Organic posts published (Organic Post Status → Published).'],
  ['Google Ads campaigns created', u => u.ads.google, 'Social Media', 'Google Ads campaigns created from ListaCRM.'],
  ['External contacts created', u => u.contacts.created, 'External Contacts', 'Lenders, title agents, inspectors and other partners added (External Contact Lifecycle).'],
  ['External contacts linked to deals', u => u.contacts.linked, 'Deals', 'External contacts linked to a deal (Deal Relationship Changed).']
]

/* ---------- Audit events (Audit Events sheet) ---------- */
const ev = (o) => ({ followUp: null, ref: null, ...o })
export function systemEvents(w, members = [], invoices = [], usage) {
  const { int } = seeded(w.id + ':e')
  const out = []
  const owner = members.find(m => m.owner)
  const ms = milestones(w, members)
  const who = owner ? owner.name : 'Owner'
  const time = () => [int(8, 19), int(0, 59)]
  const push = (day, o) => { if (day && daysFrom(day) <= 0) out.push(ev({ at: at(day, ...time()), ...o })) }
  // Workspace & Onboarding
  push(ms.created, { category: 'Workspace & Onboarding', event: 'Workspace Created', status: 'Created', level: 'Success', actor: who, actorType: 'User', detail: `${w.name} was created on ${w.plan}.` })
  push(ms.firstLogin, { category: 'Workspace & Onboarding', event: 'First Login', status: 'Completed', level: 'Success', actor: who, actorType: 'User', detail: `${who} logged in for the first time.` })
  push(ms.firstLead, { category: 'Workspace & Onboarding', event: 'First Lead Created', status: 'Completed', level: 'Success', actor: who, actorType: 'User', detail: `First Lead created by ${who}.` })
  push(ms.firstDeal, { category: 'Workspace & Onboarding', event: 'First Deal Created', status: 'Completed', level: 'Success', actor: who, actorType: 'User', detail: `First Deal created by ${who}.` })
  // Completed is recorded right after the last step, never before it
  const dealAt = out.find(e => e.event === 'First Deal Created')?.at
  if (w.onboarding.step >= 4 && dealAt) out.push(ev({ at: dealAt.slice(0, 14) + String(Math.min(59, +dealAt.slice(14) + 1)).padStart(2, '0'), category: 'Workspace & Onboarding', event: 'Onboarding Status Changed', status: 'Completed', level: 'Success', actor: 'ListaCRM', actorType: 'System', detail: 'Onboarding moved to Completed. Last completed step: First deal created.' }))
  else if (w.onboarding.stalled >= 7) push(addDays(TODAY, -w.onboarding.stalled + 7), { category: 'Workspace & Onboarding', event: 'Onboarding Status Changed', status: 'Stalled', level: 'Warning', actor: 'ListaCRM', actorType: 'System', detail: `Onboarding moved to Stalled. Last completed step: ${['Workspace created', 'Team invited', 'Leads imported'][w.onboarding.step - 1]}.`, followUp: 'Contact the owner and guide them to the next step' })
  // Users, Roles & Seats
  for (const m of members) {
    if (m.status === 'Invited' || m.status === 'Invite expired') {
      push(m.invited, { category: 'Users, Roles & Seats', event: 'Invitation Status Changed', status: 'Sent', level: 'Pending', actor: who, actorType: 'User', detail: `Invitation for ${m.email} is now Sent.` })
      if (m.status === 'Invite expired') push(addDays(m.invited, 7), { category: 'Users, Roles & Seats', event: 'Invitation Status Changed', status: 'Expired', level: 'Warning', actor: 'ListaCRM', actorType: 'System', detail: `Invitation for ${m.email} is now Expired.`, followUp: 'Pending invite — ask the owner to resend or cancel' })
    } else if (!m.owner && m.joined && -daysFrom(m.joined) <= 120) {
      push(m.joined, { category: 'Users, Roles & Seats', event: 'Invitation Status Changed', status: 'Accepted', level: 'Success', actor: m.name, actorType: 'User', detail: `Invitation for ${m.email} is now Accepted.` })
      push(m.joined, { category: 'Users, Roles & Seats', event: 'Seat Assignment Changed', status: 'Assigned', level: 'Success', actor: 'ListaCRM', actorType: 'System', detail: `A seat was Assigned for ${m.name}.` })
    }
  }
  // Subscription, Billing & Add-ons
  for (const inv of invoices.slice(0, 6)) {
    const failed = inv.status === 'Failed'
    push(inv.issued, { category: 'Subscription, Billing & Add-ons', event: 'Invoice Status Changed', status: failed ? 'Failed' : 'Paid', level: failed ? 'Failed' : 'Success', actor: 'Stripe', actorType: 'Provider', detail: `Invoice ${inv.id} is ${failed ? 'Failed' : 'Paid'}. Amount: $${inv.total.toLocaleString('en-US')}.`, ref: inv.id, followUp: failed ? 'Payment failed — contact the billing owner' : null })
  }
  if (w.status === 'Grace period') push(addDays(w.renews, 1), { category: 'Subscription, Billing & Add-ons', event: 'Grace Period Status', status: 'Started', level: 'Critical', actor: 'ListaCRM', actorType: 'System', detail: `Grace period Started. Expires: ${fmtDate(w.endsAt)}.`, followUp: 'High-priority billing follow-up before expiry' })
  if (w.scheduled?.kind === 'downgrade') push(addDays(TODAY, -int(1, 12)), { category: 'Subscription, Billing & Add-ons', event: 'Plan Changed', status: 'Downgrade Scheduled', level: 'Warning', actor: who, actorType: 'User', detail: `Plan changed from ${w.plan} to ${w.scheduled.to} on ${fmtDate(w.scheduled.at)}.`, followUp: 'Retention outreach before the downgrade' })
  // Email & Deliverability
  if (w.web.emailDomain === 'Verified') push(clampDay(addDays(w.since, int(2, 20))), { category: 'Email & Deliverability', event: 'Email Domain Setup', status: 'Verified', level: 'Success', actor: 'Email provider', actorType: 'Provider', detail: 'Email domain verified. SPF, DKIM and DMARC pass.' })
  if (usage) {
    if (usage.drip.active) push(addDays(TODAY, -int(3, 28)), { category: 'Drip Campaigns & Automation', event: 'Drip Campaign Status', status: 'Active', level: 'Success', actor: who, actorType: 'User', detail: `Drip campaign New lead welcome is now Active.` })
    if (usage.social.reconnect) push(addDays(TODAY, -int(1, 9)), { category: 'Social Media', event: 'Social Account Connection', status: 'Reconnect Required', level: 'Warning', actor: 'Meta', actorType: 'Provider', detail: `${who} social account: Reconnect Required.`, followUp: 'Send reconnect guidance' })
    if (usage.signals.calendarFailed) push(addDays(TODAY, -int(1, 6)), { category: 'Activities, Tasks & Calendar', event: 'Calendar Connection', status: 'Sync Failed', level: 'Failed', actor: 'Google', actorType: 'Provider', detail: `${who} calendar: Sync Failed.`, followUp: 'Investigate repeated sync failures' })
    if (usage.signals.loginFailed) push(addDays(TODAY, -int(0, 10)), { category: 'Security & Access', event: 'Authentication / Session Event', status: 'Login Failed', level: 'Warning', actor: who, actorType: 'User', detail: `${who}: Login Failed. Reason: wrong password 5 times.` })
    if (usage.signals.exportDone) push(addDays(TODAY, -int(1, 25)), { category: 'Data & Export', event: 'Data Export', status: 'Completed', level: 'Warning', actor: who, actorType: 'User', detail: `Export EXP-${w.id.slice(3)}: Completed. Scope: all leads (${usage.leads.created + 400} rows).`, followUp: 'Large export — check for offboarding' })
    if (!usage.listings.mlsHealthy && w.addons.some(a => a.id.startsWith('IDX'))) push(TODAY, { category: 'IDX / MLS & Verification', event: 'IDX / MLS Sync Status', status: 'Failed', level: 'Failed', actor: 'MLS provider', actorType: 'Provider', detail: 'MLS sync Failed. Listings processed: 0.', followUp: 'Repeated failures — alert Ops' })
  }
  return out
}

// Operator actions (Backoffice) mapped to the BRD categories, event names and status values of the Audit Events sheet.
// [category, event, status, level, follow-up]. Where the sheet has no value for an action, the closest one is used and
// the product word stays in the details (Deactivated user → Suspended; Withdrawn cancellation stays until decided).
export const OPERATOR_EVENTS = {
  'Suspended workspace': ['Workspace & Onboarding', 'Workspace Status Changed', 'Suspended', 'Critical', 'Suspension — high-priority follow-up'],
  'Reactivated workspace': ['Workspace & Onboarding', 'Workspace Status Changed', 'Reactivated', 'Success'],
  'Scheduled cancellation': ['Subscription, Billing & Add-ons', 'Cancellation', 'Scheduled', 'Warning', 'Retention or offboarding follow-up'],
  'Withdrew cancellation': ['Subscription, Billing & Add-ons', 'Cancellation', 'Withdrawn', 'Success'],
  'Edited workspace profile': ['Workspace & Onboarding', 'Workspace Profile Changed', 'Changed', 'Success'],
  'Invited user': ['Users, Roles & Seats', 'Invitation Status Changed', 'Sent', 'Pending'],
  'Cancelled invitation': ['Users, Roles & Seats', 'Invitation Status Changed', 'Cancelled', 'Success'],
  'Resent invitation': ['Users, Roles & Seats', 'Invitation Status Changed', 'Resent', 'Pending'],
  'Restored invitation': ['Users, Roles & Seats', 'Invitation Status Changed', 'Sent', 'Pending'],
  'Deactivated user': ['Users, Roles & Seats', 'User Status Changed', 'Suspended', 'Warning'],
  'Reactivated user': ['Users, Roles & Seats', 'User Status Changed', 'Reactivated', 'Success'],
  'Assigned seat': ['Users, Roles & Seats', 'Seat Assignment Changed', 'Assigned', 'Success'],
  'Unassigned seat': ['Users, Roles & Seats', 'Seat Assignment Changed', 'Unassigned', 'Pending'],
  'Changed user email': ['Users, Roles & Seats', 'User Email Changed', 'Changed', 'Success'],
  'Sent password reset': ['Security & Access', 'Authentication / Session Event', 'Force Re-auth', 'Success'],
  'Signed out all sessions': ['Security & Access', 'Authentication / Session Event', 'Session Revoked', 'Warning'],
  'Disabled microsite': ['Microsite, Domain & SSL', 'Microsite Publish Status', 'Disabled', 'Critical', 'Microsite taken offline — tell the agent what to fix'],
  'Restored microsite': ['Microsite, Domain & SSL', 'Microsite Publish Status', 'Restored', 'Success'],
  'Added internal note': ['Workspace & Onboarding', 'Internal Note Added', 'Added', 'Success']
}
// Subscription events (SUB_EVENTS) mapped to the sheet's event names
export const SUB_EVENT_NAMES = {
  'Plan change': 'Plan Changed', 'Subscription renewal': 'Subscription Renewal', 'Invoice status': 'Invoice Status Changed', 'Grace period': 'Grace Period Status',
  Cancellation: 'Cancellation', 'Seat purchase': 'Seat Purchase', 'Seat reduction': 'Seat Reduction', 'Add-on purchase': 'Add-on Purchase', 'Add-on status': 'Add-on Status Changed', 'Add-on assignment': 'Add-on Assigned'
}
export { DAY }
