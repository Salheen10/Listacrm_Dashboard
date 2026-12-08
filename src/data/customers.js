// Customers (workspace directory + Workspace 360). Built on top of SUBSCRIPTIONS so plan, status, MRR and seats
// always match the Subscriptions and Financials pages. CRM numbers (leads, deals, listings) are seeded here;
// in production they come from the workspace's CRM, read-only.
import { SUBSCRIPTIONS, TODAY, addDays, daysFrom, PAID } from './subscriptions'
import { planById } from './catalog'

let seed = 7102026
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1))

// Only Stellar MLS (Florida) is supported, so every workspace is in Florida
const CITIES = ['Tampa', 'Orlando', 'Sarasota', 'Clearwater', 'Lakeland', 'St. Petersburg', 'Bradenton', 'Kissimmee', 'Palm Coast', 'Winter Park', 'Ocala', 'Daytona Beach', 'Fort Myers', 'Naples', 'Gainesville', 'Melbourne']
export const TYPES = [
  { id: 'Brokerage', help: 'A brokerage with offices and teams. On the Brokerage or Enterprise plan.' },
  { id: 'Team', help: 'A team inside or outside a brokerage. On the Growth plan.' },
  { id: 'Solo agent', help: 'One agent working alone. On the Starter plan.' }
]
export const typeOf = plan => (plan === 'Starter' ? 'Solo agent' : plan === 'Growth' ? 'Team' : 'Brokerage')

export const ONBOARDING_STEPS = ['Workspace created', 'Team invited', 'Leads imported', 'First deal created']
export const ONB_FILTERS = [
  ['done', 'Completed', 'All 4 onboarding steps are done.'],
  ['progress', 'In progress', 'Some steps are left and there was progress in the last 7 days.'],
  ['stalled', 'Stalled', 'Steps are left and nothing changed for 7 days or more.']
]
export const ACTIVE_WINDOWS = [['7', 'Active in last 7 days'], ['14+', 'Inactive 14+ days'], ['30+', 'Inactive 30+ days'], ['low', 'Low adoption (under a third active this week)']]

// Workspace access state on top of the billing status. Suspended blocks sign-in; billing keeps its schedule.
export const SUSPEND_REASONS = ['Billing', 'Chargeback', 'Policy or terms', 'Security', 'Owner request', 'Other']
export const CANCEL_REASONS = ['Price', 'Missing feature', 'Switched to a competitor', 'Out of business', 'Non-payment', 'Other']
// The CRM's roles (Solo Agent is the single role of a Starter workspace)
export const ROLES = ['Broker Admin', 'Office Admin', 'Team Leader', 'Team Member']
export const ROLE_HELP = {
  'Broker Admin': 'Runs the whole brokerage: billing, offices, teams and members.',
  'Office Admin': 'Manages one office and its teams.',
  'Team Leader': 'Leads a team and sees the team’s leads and deals.',
  'Team Member': 'Works their own leads, deals and listings.',
  'Solo Agent': 'One-person workspace with full access.'
}

const FIRST = ['Dana', 'Marcus', 'Priya', 'Elena', 'Tom', 'Grace', 'Ana', 'Leo', 'Nora', 'Sam', 'Jordan', 'Chloe', 'Ben', 'Ivy', 'Omar', 'Kara', 'Ryan', 'Mia', 'Luis', 'Hana', 'Owen', 'Zoe', 'Adam', 'Rita']
const LAST = ['Whitfield', 'Lee', 'Raman', 'Cruz', 'Becker', 'Kim', 'Silva', 'Grant', 'Hayes', 'Ortiz', 'Miles', 'Park', 'Doyle', 'Chen', 'Haddad', 'Wells', 'Santos', 'Reyes', 'Novak', 'Price']
const slug = s => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')

function enrich(s, i) {
  const type = typeOf(s.plan)
  const ageDays = -daysFrom(s.since)
  let step = 4, stalled = 0
  if (ageDays < 45) { step = int(1, 4); if (step < 4) stalled = rnd() < 0.12 ? int(7, 20) : int(0, 5) }
  else if (rnd() < 0.04) { step = int(2, 3); stalled = int(9, 40) }
  const seats = s.seats.used || 1
  const leads = s.status === 'Cancelled' ? int(0, 80) : Math.round(seats * int(40, 180))
  const deals = Math.round(leads * (0.02 + rnd() * 0.05))
  const months = Math.max(1, Math.round(ageDays / 30.4))
  const paidMonths = Math.max(1, months)
  return {
    ...s,
    type,
    city: CITIES[i % CITIES.length] + ', FL',
    onboarding: { step, stalled },
    crm: {
      leads, deals, listings: type === 'Solo agent' ? int(2, 30) : Math.round(seats * int(4, 30)),
      closedValue: Math.round(deals * int(2, 9) * 310000 / 1000) * 1000,
      verifiedPct: int(40, 100)
    },
    lifetime: Math.round(paidMonths * (s.listMrr || planById(s.plan).price) * (0.85 + rnd() * 0.15)),
    invoicesPaid: paidMonths,
    // Microsites and IDX requests live in data/idx.js. The skipped draws keep the seeded numbers of later workspaces stable.
    web: (() => { if (s.addons.some(a => a.id.startsWith('IDX'))) rnd(); rnd(); rnd(); return { emailDomain: rnd() < 0.7 ? 'Verified' : 'Not set up' } })(),
    tags: [],
    // Profile fields operators can edit (POC 3.1). Phone numbers use the fictional 555 range.
    logo: null, country: 'US', timezone: 'America/New_York', phoneCountry: 'US', phone: `(305) 555-${String(1000 + (i * 37) % 9000).slice(-4)}`
  }
}

export const WORKSPACES = SUBSCRIPTIONS.map(enrich)
export const wsById = id => WORKSPACES.find(w => w.id === id)

// Seeded suspensions so the directory shows real examples: billing ones from failed payments, policy ones from active
const susp = []
WORKSPACES.filter(w => w.status === 'Grace period').slice(0, 4).forEach((w, i) => susp.push([w.id, i < 3 ? 'Billing' : 'Chargeback', -int(2, 9)]))
WORKSPACES.filter(w => w.status === 'Grace period').slice(4, 5).forEach(w => susp.push([w.id, 'Chargeback', -4]))
WORKSPACES.filter(w => w.status === 'Active' && !w.fixed).slice(40, 43).forEach((w, i) => susp.push([w.id, ['Policy or terms', 'Security', 'Owner request'][i], -int(3, 20)]))
export const SEED_SUSPENSIONS = susp.map(([id, reason, d]) => ({ id, reason, at: addDays(TODAY, d) + 'T10:' + String(10 + (-d % 40)).padStart(2, '0'), by: 'Ops Admin', note: reason === 'Billing' ? 'Grace period ended without payment.' : reason === 'Chargeback' ? 'Card issuer reversed the last payment.' : 'See internal notes.' }))

/* ---------- Members (generated once per workspace, then kept in the store) ---------- */
export function seedMembers(w) {
  let s2 = Number(w.id.slice(3)); const r = () => { s2 = (s2 * 9301 + 49297) % 233280; return s2 / 233280 }
  const used = Math.max(1, w.seats.used)
  const domain = slug(w.name).slice(0, 16) + '.example'
  const teams = w.type === 'Brokerage' ? ['Main office', 'North team', 'Downtown team'] : w.type === 'Team' ? [w.name.replace(/ (Team|Realty|Homes|Properties|Group|LLC|Agents|Partners|Brokers|Living|Real Estate)$/g, '') + ' team'] : ['—']
  const out = []
  for (let i = 0; i < used; i++) {
    const first = FIRST[(Number(w.id.slice(3)) + i * 7) % FIRST.length], last = LAST[(Number(w.id.slice(3)) + i * 3) % LAST.length]
    const role = w.type === 'Solo agent' ? 'Solo Agent' : i === 0 ? 'Broker Admin' : w.type === 'Brokerage' && i === 1 ? 'Office Admin' : i === 2 ? 'Team Leader' : 'Team Member'
    out.push({
      id: `${w.id}-m${i}`, name: i === 0 ? w.owner : `${first} ${last}`, email: `${(i === 0 ? w.owner : first).split(' ')[0].toLowerCase()}@${domain}`,
      role, owner: i === 0, status: 'Active', seat: true, team: teams[i % teams.length],
      joined: addDays(w.since, i === 0 ? 0 : Math.round(r() * Math.max(1, -daysFrom(w.since)))), lastActive: i === 0 ? w.lastActive : Math.round(r() ** 2.2 * 50 * 1440)
    })
  }
  for (let i = 0; i < (w.pendingInvites || 0); i++) {
    const first = FIRST[(Number(w.id.slice(3)) + 11 + i) % FIRST.length]
    const sent = addDays(TODAY, -Math.round(r() * 12))
    out.push({ id: `${w.id}-i${i}`, name: `${first} ${LAST[(i + 5) % LAST.length]}`, email: `${first.toLowerCase()}@${domain}`, role: 'Team Member', status: daysFrom(sent) < -7 ? 'Invite expired' : 'Invited', seat: false, team: teams[0], invited: sent, lastActive: null })
  }
  return out
}

/* ---------- Invoices for the Billing tab (newest first) ---------- */
export function seedInvoices(w) {
  const out = []
  const step = w.interval === 'Annual' ? 365 : 30
  const amount = w.interval === 'Annual' ? Math.round(w.listMrr * 12) : w.listMrr
  let d = w.status === 'Cancelled' ? w.endsAt : w.renews && daysFrom(w.renews) <= 0 ? w.renews : addDays(w.renews || TODAY, -step)
  let n = 0
  while (d && daysFrom(d) >= daysFrom(w.since) && n < 14) {
    const failed = n === 0 && w.status === 'Grace period'
    // Cards are charged on the issue date, so a paid invoice is paid the day it is issued
    out.push({ id: `INV-${w.id.slice(3)}-${String(40 - n).padStart(3, '0')}`, issued: d, due: addDays(d, 7), status: failed ? 'Failed' : 'Paid', total: amount,
      period: [d, addDays(d, step - 1)], plan: `${w.plan} · ${w.interval}`, paidAt: failed ? null : d })
    d = addDays(d, -step); n++
  }
  return out
}

/* ---------- Seeded operator activity (audit log for customer actions) ---------- */
export function seedActivity() {
  const ev = []
  SEED_SUSPENSIONS.forEach(s => ev.push({ at: s.at, actor: s.by, action: 'Suspended workspace', ws: s.id, detail: s.note, tone: 'bad', from: wsById(s.id)?.status || 'Active', to: 'Suspended', reason: s.reason }))
  const pick = WORKSPACES.filter(w => w.status !== 'Cancelled').slice(6, 40)
  const A = [
    ['Support', 'Added internal note', 'Owner asked how to import leads from a CSV.', 'info'],
    ['Ops Admin', 'Reactivated workspace', 'Payment recovered.', 'ok'],
    ['Support', 'Sent password reset', 'Member asked for a new link.', 'neutral'],
    ['Ops Admin', 'Edited workspace profile', 'Owner email changed.', 'neutral'],
    ['Support', 'Invited user', 'Agent invited at the owner’s request.', 'info'],
    ['Ops Admin', 'Deactivated user', 'Agent left the brokerage.', 'warn']
  ]
  for (let i = 0; i < 23; i++) {
    const w = pick[i % pick.length], a = A[i % A.length]
    ev.push({ at: addDays(TODAY, -int(0, 29)) + `T${String(int(8, 18)).padStart(2, '0')}:${String(int(0, 59)).padStart(2, '0')}`, actor: a[0], action: a[1], ws: w.id, detail: a[2], tone: a[3] })
  }
  return ev.sort((a, b) => (a.at < b.at ? 1 : -1))
}

export const isPaid = w => PAID.includes(w.status)
export { TODAY }
