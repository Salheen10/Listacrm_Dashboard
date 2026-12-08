// Seeded subscription book for the Subscriptions page (read-only in R1).
// Every number on the page is derived from SUBSCRIPTIONS and SUB_EVENTS, so filters stay consistent.
// In production these come from the subscription, invoice and audit-log APIs.
import { PLANS, ADDONS, planById } from './catalog'

export const TODAY = '2026-10-07'
const DAY = 86400000
const t0 = Date.parse(TODAY + 'T00:00:00Z')
export const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10)
export const daysFrom = iso => Math.round((Date.parse(iso + 'T00:00:00Z') - t0) / DAY)

export const SUB_STATUSES = [
  { id: 'Active', tone: 'ok', help: 'Paid and in good standing. A note shows a scheduled downgrade or seat change.' },
  { id: 'Grace period', tone: 'warn', help: 'A payment failed, so the workspace went straight into a 14-day grace period. Access continues while automatic retries run; if none succeeds by the end, the workspace is suspended. The note shows the next retry and the suspension date.' },
  { id: 'Cancelling', tone: 'purple', help: 'Cancellation is scheduled for the period end. Access and MRR continue until then.' },
  { id: 'Cancelled', tone: 'neutral', help: 'Ended. Not in MRR. The note shows the date and the reason.' }
]
export const subTone = s => (SUB_STATUSES.find(x => x.id === s) || {}).tone || 'neutral'
export const subHelp = s => (SUB_STATUSES.find(x => x.id === s) || {}).help || ''
export const PAID = ['Active', 'Grace period', 'Cancelling']
export const AT_RISK = ['Grace period']
export const GRACE_DAYS = 14

export const SEAT_LEVELS = [
  { id: 'under', label: 'Underused', help: 'Under 50% of paid seats in use. Contraction risk: check adoption before the renewal.' },
  { id: 'ok', label: 'Healthy', help: '50% to 99% of paid seats are in use.' },
  { id: 'cap', label: 'At cap', help: 'Every paid seat is in use. A signal for extra seats or a plan upgrade.' }
]
export const seatLevel = s => (!s.paid ? null : s.used >= s.paid ? 'cap' : s.used / s.paid < 0.5 ? 'under' : 'ok')

const REASONS = ['Price', 'Missing feature', 'Switched provider', 'Out of business', 'Non-payment', 'Other']
const ROLES = ['Workspace owner', 'Workspace admin']
const FIRST = ['Dana Lee', 'Omar Haddad', 'Rania Fouad', 'Leah Brooks', 'Maya Chen', 'Sam Ortiz', 'Nadia Karim', 'Chris Patel', 'Ava Brooks', 'Yusuf Adel', 'Ella Ward', 'Karim Saleh']

// deterministic PRNG so the book never changes between reloads
let seed = 20261007
const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const pick = a => a[Math.floor(rnd() * a.length)]
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1))

const PRE = ['Skyline', 'Harbor & Main', 'Northgate', 'Cedar Point', 'Oakridge', 'Lakeside', 'Bluebird', 'Summit', 'Palm Coast', 'Riverstone', 'Green Valley', 'Silverline', 'Maple Crest', 'Bayview', 'Ironwood', 'Crescent', 'Golden Gate', 'Pinehurst', 'Red Rock', 'Stonebridge', 'Westfield', 'Highland', 'Coral Bay', 'Elm Street', 'Brightwater', 'Foxglove', 'Granite', 'Horizon', 'Juniper', 'Keystone', 'Lighthouse', 'Meadowbrook', 'Nova', 'Orchard', 'Prairie', 'Quail Run', 'Redwood', 'Sandstone', 'Tidewater', 'Union Square', 'Vista', 'Willow', 'Yellowstone', 'Zenith', 'Aspen', 'Beacon', 'Canyon', 'Desert Rose', 'Evergreen', 'Fairway']
const SUF = ['Realty', 'Realty Group', 'Homes', 'Properties', 'Brokers', 'Team', 'Real Estate', 'Agents', 'Partners', 'Living']
const slug = s => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '')

// Target book per plan: [established, new in the last 45 days]. ListaCRM has no free trial: every workspace pays from day one.
const BOOK = { Starter: [362, 30], Growth: [218, 18], Brokerage: [128, 10], Enterprise: [8, 0] }
const CANCELLED = 36

// Most workspaces were active this week; about 5% have gone quiet for 14 to 44 days
const lastSeen = v => Math.floor(v > 0.95 ? (14 + ((v - 0.95) / 0.05) * 30) * 1440 : (v / 0.95) ** 3 * 7 * 1440)

function makeSub(n, plan, status) {
  const p = planById(plan)
  const name = `${PRE[n % PRE.length]} ${SUF[Math.floor(n / PRE.length) % SUF.length]}`
  const interval = plan === 'Enterprise' || rnd() < 0.28 ? 'Annual' : 'Monthly'
  const extra = plan === 'Starter' ? 0 : rnd() < 0.24 ? int(1, plan === 'Enterprise' ? 12 : 9) : 0
  const paidSeats = p.freeSeats + extra
  const u = rnd()
  const used = status === 'Cancelled' ? 0 : plan === 'Starter' ? (rnd() < 0.05 ? 0 : 1) : u < 0.12 ? paidSeats : u < 0.25 ? Math.max(1, Math.floor(paidSeats * 0.3)) : Math.max(1, Math.round(paidSeats * (0.55 + rnd() * 0.44)))
  const addons = []
  const a = rnd()
  if (a < 0.07) addons.push({ id: 'IDX Core', price: 199 })
  else if (a < 0.12) addons.push({ id: 'IDX Pro', price: 349 })
  if (rnd() < 0.08) addons.push({ id: 'Extra Microsite', price: 29, unassigned: rnd() < 0.15 })
  const base = interval === 'Annual' ? p.annualPrice / 12 : p.price
  const mrrFull = Math.round(base + extra * 35 + addons.reduce((x, y) => x + y.price, 0))
  const owner = pick(FIRST)
  const s = {
    id: 'WS-' + (20001 + n), name, email: `${['ops', 'admin', 'team', 'hello', 'office', 'billing'][n % 6]}@${slug(name).slice(0, 18)}.com`,
    owner, plan, interval, status, extra, seats: { included: p.freeSeats, paid: paidSeats, used: Math.min(used, paidSeats) },
    addons, mrr: PAID.includes(status) ? mrrFull : 0, listMrr: mrrFull,
    since: addDays(TODAY, -int(20, 900)), lastActive: status === 'Cancelled' ? int(14, 60) * 24 * 60 : lastSeen(rnd()),
    note: '', renews: null, scheduled: null, reason: null, endsAt: null, pm: (rnd(), 'Card'), // ListaCRM accepts payment cards only
    pendingInvites: (v => (plan === 'Starter' ? 0 : v))(rnd() < 0.2 ? int(1, 3) : 0) // Starter has one seat: no invitations
  }
  if (status === 'New') { s.status = 'Active'; s.mrr = mrrFull; s.since = addDays(TODAY, -int(1, 45)); s.renews = addDays(s.since, interval === 'Annual' ? 365 : daysFrom(s.since) + 30 > 0 ? 30 : 60) }
  else if (status === 'Cancelled') { s.endsAt = addDays(TODAY, -int(1, 90)); s.reason = pick(REASONS) }
  // A failed payment starts the grace period right away: retries run inside it, then the workspace is suspended
  else if (status === 'Grace retrying') { s.status = 'Grace period'; s.mrr = mrrFull; s.renews = addDays(TODAY, -int(1, 6)); s.attempt = int(1, 3); s.nextRetry = addDays(TODAY, int(1, 3)); s.endsAt = addDays(s.renews, GRACE_DAYS) }
  else if (status === 'Grace period') { s.renews = addDays(TODAY, -int(7, 12)); s.endsAt = addDays(TODAY, int(1, 6)); s.renews = addDays(s.endsAt, -GRACE_DAYS); s.attempt = 4 }
  else { s.renews = addDays(TODAY, interval === 'Annual' ? int(1, 365) : int(1, 30)) }
  if (status === 'Cancelling') { s.endsAt = s.renews; s.reason = pick(REASONS.slice(0, 4)) }
  return s
}

function build() {
  const out = []
  let n = 0
  for (const plan of Object.keys(BOOK)) {
    const [paid, fresh] = BOOK[plan]
    for (let i = 0; i < paid; i++) out.push(makeSub(n++, plan, 'Active'))
    for (let i = 0; i < fresh; i++) out.push(makeSub(n++, plan, 'New'))
  }
  // lifecycle states among paid subscriptions
  const paid = out.filter(s => s.status === 'Active' && daysFrom(s.since) < -45)
  const set = (count, status) => { for (let i = 0; i < count; i++) { const s = paid.splice(Math.floor(rnd() * paid.length), 1)[0]; Object.assign(s, makeSub(Number(s.id.slice(3)) - 20001, s.plan, status), { id: s.id, name: s.name, email: s.email }) } }
  set(17, 'Grace retrying'); set(9, 'Grace period'); set(12, 'Cancelling')
  // scheduled contraction on active subscriptions
  paid.filter(s => s.plan !== 'Starter' && s.interval === 'Monthly').slice(0, 7).forEach(s => {
    const lower = PLANS[PLANS.findIndex(p => p.id === s.plan) - 1].id
    s.scheduled = { kind: 'downgrade', to: lower, at: s.renews, delta: -(s.listMrr - planById(lower).price) }
  })
  paid.filter(s => s.extra >= 2 && !s.scheduled).slice(0, 4).forEach(s => {
    const to = s.seats.paid - Math.ceil(s.extra / 2)
    s.scheduled = { kind: 'seats', from: s.seats.paid, to, at: s.renews, delta: -(s.seats.paid - to) * 35 }
  })
  const base = out.length
  for (let i = 0; i < CANCELLED; i++) out.push(makeSub(base + i, pick(['Starter', 'Starter', 'Growth', 'Brokerage']), 'Cancelled'))
  // Hand-picked rows matching the Figma examples come first
  const fixed = [
    ['Skyline Realty Group', 'Brokerage', 'Monthly', 'Active'], ['Harbor & Main Homes', 'Growth', 'Annual', 'Grace period'],
    ['Northgate Properties', 'Growth', 'Monthly', 'Grace period'], ['Cedar Point Realty', 'Starter', 'Monthly', 'Active'],
    ['Oakridge Team', 'Growth', 'Monthly', 'Active'], ['Lakeside Brokers LLC', 'Brokerage', 'Annual', 'Cancelling']
  ]
  fixed.forEach(([name, plan, interval, status], i) => {
    const s = out.find(x => x.plan === plan && x.status === status && !x.fixed && (status !== 'Active' || !x.scheduled))
    if (!s) return
    s.fixed = true; s.name = name; s.email = `${['ops', 'admin', 'team', 'hello', 'lead', 'office'][i]}@${slug(name).slice(0, 18)}.com`; s.interval = interval
    const p = planById(plan); const b = interval === 'Annual' ? p.annualPrice / 12 : p.price
    s.listMrr = Math.round(b + s.extra * 35 + s.addons.reduce((x, y) => x + y.price, 0)); s.mrr = PAID.includes(status) ? s.listMrr : 0
  })
  // Keep workspace names unique (the generator repeats after 500 names, and hand-picked names can collide)
  const CITIES = ['Tampa', 'Orlando', 'Sarasota', 'Naples', 'Ocala', 'Destin', 'Jupiter', 'Venice', 'Sanford', 'Largo', 'Delray', 'Stuart']
  const seen = new Set(out.filter(s => s.fixed).map(s => s.name))
  out.filter(s => !s.fixed).forEach((s, i) => {
    const base = s.name
    for (let k = 0; seen.has(s.name); k++) s.name = k < CITIES.length ? `${base} of ${CITIES[(i + k) % CITIES.length]}` : `${base} ${k}`
    seen.add(s.name)
  })
  return out.sort((a, b) => (b.fixed ? 1 : 0) - (a.fixed ? 1 : 0))
}

export const SUBSCRIPTIONS = build()

/* ---------- Renewal: auto-renew or manual (no random draws, so the seeded data stays the same) ---------- */
export const RENEWALS = [
  ['auto', 'Auto-renew', 'The card on file is charged automatically on the renewal date.'],
  ['manual', 'Manual renewal', 'Auto-renew is off. The owner renews from Billing before the renewal date; if not, the workspace enters its grace period.'],
  ['none', 'Not renewing', 'A cancellation is scheduled, or the subscription has ended.']
]
for (const s of SUBSCRIPTIONS) s.renewal = ['Cancelling', 'Cancelled'].includes(s.status) ? 'none' : Number(s.id.slice(3)) % 7 === 3 ? 'manual' : 'auto'
export const renewalOf = (s, access = s.status) => (['Cancelling', 'Cancelled'].includes(access) ? 'none' : s.renewal)
export const renewalLabel = (s, access) => RENEWALS.find(r => r[0] === renewalOf(s, access))[1]

/* ---------- Status note under the pill ---------- */
const short = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const subNote = s => {
  if (s.status === 'Grace period') return s.nextRetry ? `Retry ${short(s.nextRetry)} · suspends ${short(s.endsAt)}` : `Retries done · suspends ${short(s.endsAt)}`
  if (s.status === 'Cancelling') return `Ends ${short(s.endsAt)} · ${s.reason}`
  if (s.status === 'Cancelled') return `${short(s.endsAt)} · ${s.reason}`
  if (s.scheduled?.kind === 'downgrade') return `Downgrade to ${s.scheduled.to} on ${short(s.scheduled.at)}`
  if (s.scheduled?.kind === 'seats') return `Seats ${s.scheduled.from} → ${s.scheduled.to} on ${short(s.scheduled.at)}`
  return ''
}
export const renewText = s => {
  if (s.status === 'Cancelled') return { date: '—', sub: '' }
  const d = daysFrom(s.endsAt && s.status === 'Cancelling' ? s.endsAt : s.renews)
  const date = s.status === 'Cancelling' ? 'Ends ' + short(s.endsAt) : d < 0 ? 'Was due ' + short(s.renews) : fmt(s.renews)
  const sub = d < 0 ? `${-d} ${-d === 1 ? 'day' : 'days'} overdue` : `in ${d} ${d === 1 ? 'day' : 'days'}`
  return { date, sub }
}
const fmt = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
export const ago = mins => (mins < 60 ? `${Math.max(1, mins)}m ago` : mins < 1440 ? `${Math.round(mins / 60)}h ago` : `${Math.round(mins / 1440)}d ago`)

/* ---------- Entitlements (resolved from plan + add-ons) ---------- */
export const entitlements = s => {
  const idx = s.addons.find(a => a.id.startsWith('IDX'))
  const ms = s.addons.filter(a => a.id === 'Extra Microsite').length
  return [
    ['Seats', `${s.seats.paid} · ${s.seats.included} included${s.extra ? ` + ${s.extra} extra` : ''}`],
    ['Microsites', `1 included${ms ? ` + ${ms} extra` : ''}`],
    ['IDX', idx ? `${idx.id} · active` : 'Not included'],
    ['Leads, deals and listings', 'Included'],
    ['Drip campaigns', s.plan === 'Starter' ? 'Up to 3 active' : s.plan === 'Growth' ? 'Up to 10 active' : 'Unlimited'],
    ['Team routing', s.plan === 'Starter' ? 'Not included' : 'Included']
  ]
}

/* ---------- Audit-log events: Subscription, Billing & Add-ons ---------- */
// Event names, statuses and follow-up rules follow "ListaCRM Simplified Audit Log Categories v2".
export const EVENT_TYPES = ['Plan change', 'Subscription renewal', 'Invoice status', 'Grace period', 'Cancellation', 'Seat purchase', 'Seat reduction', 'Add-on purchase', 'Add-on status', 'Add-on assignment']
function buildEvents() {
  const ev = []
  let k = 0
  const at = (daysAgo, mins) => new Date(t0 - daysAgo * DAY + (mins ?? int(7 * 60, 19 * 60)) * 60000).toISOString().slice(0, 16)
  const push = (s, e) => ev.push({ id: 'EV-' + (10000 + k++), ws: s.id, workspace: s.name, plan: s.plan, ...e })
  for (const s of SUBSCRIPTIONS) {
    const owner = { actor: s.owner, role: pick(ROLES) }
    const sys = { actor: 'System', role: 'Billing' }
    if (s.status === 'Grace period' && s.nextRetry) push(s, { at: at(daysFrom(TODAY) - daysFrom(s.renews)), type: 'Invoice status', result: 'Failed', tone: 'bad', details: `Renewal invoice · $${s.listMrr * (s.interval === 'Annual' ? 12 : 1)} · next retry ${short(s.nextRetry)}`, actor: 'Stripe', role: 'System', follow: true })
    if (s.status === 'Grace period') push(s, { at: at(-daysFrom(s.renews)), type: 'Grace period', result: 'Started', tone: 'warn', details: `Payment failed · grace period ends ${short(s.endsAt)}`, ...sys, follow: true })
    if (s.status === 'Cancelling') push(s, { at: at(int(1, 20)), type: 'Cancellation', result: 'Scheduled', tone: 'purple', details: `Ends ${short(s.endsAt)} · Reason: ${s.reason}`, ...owner, follow: true })
    if (s.status === 'Cancelled') push(s, { at: at(-daysFrom(s.endsAt)), type: 'Cancellation', result: 'Applied', tone: 'neutral', details: `Subscription ended · Reason: ${s.reason}`, ...sys, follow: false })
    if (s.scheduled?.kind === 'downgrade') push(s, { at: at(int(1, 15)), type: 'Plan change', result: 'Downgrade scheduled', tone: 'warn', details: `${s.plan} → ${s.scheduled.to} on ${short(s.scheduled.at)} · −$${Math.abs(s.scheduled.delta)} MRR`, ...owner, follow: true })
    if (s.scheduled?.kind === 'seats') push(s, { at: at(int(1, 15)), type: 'Seat reduction', result: 'Scheduled', tone: 'warn', details: `${s.scheduled.from} → ${s.scheduled.to} seats on ${short(s.scheduled.at)}`, ...owner, follow: true })
    if (s.addons.some(a => a.unassigned)) push(s, { at: at(int(1, 25)), type: 'Add-on assignment', result: 'Unassigned', tone: 'neutral', details: 'Extra Microsite is not assigned to an agent', ...owner, follow: true })
    if (s.status === 'Active' && rnd() < 0.08) push(s, { at: at(int(0, 25)), type: 'Subscription renewal', result: 'Succeeded', tone: 'ok', details: `$${s.listMrr * (s.interval === 'Annual' ? 12 : 1)} · ${s.plan} · ${s.interval}`, ...sys, follow: false })
    if (s.status === 'Active' && s.extra && rnd() < 0.08) push(s, { at: at(int(0, 25)), type: 'Seat purchase', result: 'Succeeded', tone: 'ok', details: (n => `${n} extra ${n === 1 ? 'seat' : 'seats'} · +$35/mo each`)(int(1, 3)), ...owner, follow: false })
    if (PAID.includes(s.status) && s.addons.length && rnd() < 0.12) push(s, { at: at(int(0, 25)), type: 'Add-on purchase', result: 'Succeeded', tone: 'ok', details: `${s.addons[0].id} · $${s.addons[0].price}/mo`, ...owner, follow: false })
    if (s.status === 'Active' && s.plan !== 'Starter' && rnd() < 0.04) push(s, { at: at(int(0, 25)), type: 'Plan change', result: 'Upgraded', tone: 'ok', details: `${PLANS[PLANS.findIndex(p => p.id === s.plan) - 1].id} → ${s.plan}`, ...owner, follow: false })
  }
  return ev.sort((a, b) => (a.at < b.at ? 1 : -1))
}
export const SUB_EVENTS = buildEvents()

/* ---------- History shown in the drawer ---------- */
export const subHistory = s => {
  const rows = SUB_EVENTS.filter(e => e.ws === s.id).map(e => ({ text: `${e.type} · ${e.result} · ${e.details}`, at: e.at.slice(0, 10), tone: e.tone === 'purple' ? 'warn' : e.tone }))
  const prevRenewal = s.renews && addDays(s.renews, s.interval === 'Annual' ? -365 : -30)
  if (s.status !== 'Cancelled' && prevRenewal && prevRenewal > s.since) rows.push({ text: `Renewal succeeded · ${s.plan} · ${s.interval}`, at: prevRenewal, tone: 'ok' })
  rows.push({ text: `Workspace created on ${s.plan} · ${s.interval} · first payment`, at: s.since, tone: 'neutral' })
  return rows.sort((a, b) => (a.at < b.at ? 1 : -1))
}

export const ADDON_CATALOG = ADDONS
export const PLAN_LIST = PLANS
