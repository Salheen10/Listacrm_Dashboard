// Financials read model (mock).
// Every invoice is tied to a workspace and snapshots what the workspace was billed for at issue time:
// plan, billing interval, seats (included and extra) and add-ons. Amounts are integer cents.
// KPIs and MRR charts come from the Executive Overview snapshot so both pages reconcile.
import { PLANS, ADDONS, planById, addonById } from './catalog'
import { SUBSCRIPTIONS } from './subscriptions'

export const TODAY = '2026-10-07'

export const INVOICE_STATUSES = [
  { id: 'Paid', tone: 'ok', help: 'Payment succeeded. The invoice is settled.' },
  { id: 'Open', tone: 'info', help: 'Finalized and not yet charged. The card on file is charged on the due date.' },
  { id: 'Failed', tone: 'bad', help: 'The card charge failed. The workspace is in its grace period while retries run; if none succeeds, it is suspended or cancelled.' },
  { id: 'Void', tone: '', help: 'Canceled before payment. A void invoice is not owed and is excluded from revenue.' }
]
export const statusTone = s => (INVOICE_STATUSES.find(x => x.id === s) || {}).tone || ''
export const statusHelp = s => (INVOICE_STATUSES.find(x => x.id === s) || {}).help || ''

export const INVOICE_TYPES = [
  { id: 'New subscription', help: 'First invoice of a new subscription.' },
  { id: 'Renewal', help: 'Recurring invoice for the next billing period: plan, extra seats and active add-ons.' },
  { id: 'Plan change', help: 'An upgrade takes effect right away. The price difference is charged for the remaining days of the period only. Downgrades start at the next renewal and create no charge.' },
  { id: 'Extra seats', help: 'Seats bought above the plan’s included seats, charged for the remaining days of the period only. The full price applies from the next renewal.' },
  { id: 'Add-on', help: 'An add-on activated mid-period, charged for the remaining days of the period only. The full price applies from the next renewal.' }
]
export const typeHelp = t => (INVOICE_TYPES.find(x => x.id === t) || {}).help || ''

const SEAT = addonById('Extra Seat')

const hash = s => {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 6)
}
const cents = d => Math.round(d * 100)
const yearly = interval => (interval === 'ANNUAL' ? 10 : 1)
export const INTERVAL_SHORT = { MONTHLY: 'Monthly', ANNUAL: 'Annual' }

function subscriptionLines(plan, interval, seats, addons, periodLabel) {
  const p = planById(plan), k = yearly(interval), unitWord = interval === 'ANNUAL' ? 'year' : 'month'
  const lines = [{ desc: `${plan} plan · ${unitWord}ly`, detail: periodLabel, qty: 1, unit: cents(p.price * k) }]
  const extra = Math.max(0, seats - p.freeSeats)
  if (extra) lines.push({ desc: 'Extra seats', detail: `${seats} seats − ${p.freeSeats} included`, qty: extra, unit: cents(SEAT.price * k) })
  Object.entries(addons).forEach(([id, qty]) => {
    if (id === 'Extra Seat') return
    lines.push({ desc: id, detail: 'Add-on', qty, unit: cents(addonById(id).price * k) })
  })
  return lines
}

function make(wsId, issued, type, lines, extra = {}) {
  const w = WS[wsId]
  const plan = extra.plan || w[1], interval = extra.interval || w[2], seats = extra.seats || w[3], addons = extra.addons || w[4]
  lines.forEach(l => { l.amount = l.qty * l.unit })
  const subtotal = lines.reduce((x, l) => x + l.amount, 0)
  // A promo discounts one invoice line (the base plan line, or the add-on line), never the whole invoice
  const pl = extra.promo && lines[extra.promo.line || 0]
  const off = !pl ? 0 : extra.promo.full ? pl.amount : extra.promo.pct ? Math.round(pl.amount * extra.promo.pct / 100) : Math.min(pl.amount, cents(extra.promo.off))
  const discount = pl ? { code: extra.promo.code, amount: off, line: pl.desc } : null
  const total = subtotal - (discount ? discount.amount : 0)
  const net = w[9]
  const due = addDays(issued, net)
  const id = `INV-${issued.replace(/-/g, '')}-${hash(wsId + issued + type)}`
  const p = planById(plan)
  return {
    id, stripeId: 'in_1Q' + hash(id) + hash(id + 'x'), wsId, workspace: w[0], admin: w[5], email: w[6], pm: w[7],
    plan, interval, seats: { total: seats, included: p.freeSeats, extra: Math.max(0, seats - p.freeSeats) },
    addons: Object.entries(addons).filter(([id]) => id !== 'Extra Seat').map(([id, qty]) => ({ id, qty })),
    type, lines, subtotal, discount, tax: 0, total, issued, due, terms: net ? `Net ${net}` : 'Charged automatically',
    period: extra.period || '', status: 'Paid', paidAt: issued, attempts: [{ at: issued, ok: true }],
    voidReason: null, nextRetry: null, failure: null
  }
}

// Workspace directory. Financials does not invent its own workspaces: every billing story below is tied to a real
// workspace from Customers/Subscriptions (same ID, name, owner, plan, interval, seats and add-ons), picked by what
// the story needs. Dates come from that workspace's own start and renewal dates, so Workspace 360 › Billing,
// Financials and Promo Codes show the same invoices.
// ListaCRM takes payment cards only, so every invoice is charged automatically on its issue date.
const OLD = ['2000-01-01', '2026-06-30'] // started before July 2026: invoices are renewals
const ROLES = [
  // [story, plan, interval, add-on ids (sorted, joined with +), status, started between, card]. null = any.
  // Promo stories need a workspace that started inside the code's validity window.
  ['welcome', 'Starter', 'Monthly', 'Extra Microsite', 'Active', ['2026-08-01', '2026-10-07'], 'Visa •• 4242'],
  ['starter-annual', 'Starter', 'Annual', 'IDX Core', 'Active', OLD, 'Mastercard •• 5100'],
  ['churned', null, 'Monthly', null, 'Cancelled', OLD, 'Visa •• 0341'],
  ['starter-idx', 'Starter', 'Monthly', 'IDX Core', 'Active', OLD, 'Visa •• 7781'],
  ['autumn-growth', 'Growth', 'Monthly', 'IDX Core', 'Active', ['2026-09-01', '2026-10-07'], 'Visa •• 1881'],
  ['growth-annual', 'Growth', 'Annual', 'Extra Microsite+IDX Pro', 'Active', null, 'Amex •• 3005'],
  ['idx-added', 'Growth', 'Monthly', 'IDX Core', 'Active', OLD, 'Visa •• 6620'],
  ['upgrade', 'Brokerage', 'Monthly', 'IDX Pro', 'Active', OLD, 'Mastercard •• 9014'],
  ['idx-added-2', 'Growth', 'Monthly', 'Extra Microsite+IDX Core', 'Active', null, 'Visa •• 2290'],
  ['past-due', 'Growth', 'Monthly', null, 'Grace period', OLD, 'Visa •• 0019'],
  ['seats-added', 'Brokerage', 'Monthly', 'Extra Microsite+IDX Pro', 'Active', OLD, 'Amex •• 1007'],
  ['autumn-broker', 'Brokerage', null, null, 'Active', ['2026-09-01', '2026-10-07'], 'Visa •• 5566'],
  ['broker10', 'Brokerage', null, null, 'Active', ['2026-07-01', '2026-09-11'], 'Visa •• 4410'],
  ['enterprise-idx', 'Enterprise', 'Annual', 'IDX Pro', 'Active', OLD, 'Amex •• 2002'],
  ['enterprise', 'Enterprise', 'Annual', '', 'Active', OLD, 'Mastercard •• 7730']
]
const addonSig = s => s.addons.map(a => a.id).sort().join('+')
const taken = new Set()
const fits = (s, [, plan, interval, addons, status, since], strict) => !taken.has(s.id) && s.status === status &&
  (!interval || s.interval === interval) && (!plan || s.plan === plan) && (addons === null || !strict || addonSig(s) === addons) &&
  (status !== 'Cancelled' || (s.reason === 'Non-payment' && s.endsAt >= '2026-08-01')) && (!since || (s.since >= since[0] && s.since <= since[1]))

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const addDays = (s, n) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) + n)).toISOString().slice(0, 10)
// Same day n months later (clamped to the month's last day)
const addMonths = (s, n) => {
  const y = +s.slice(0, 4), m = +s.slice(5, 7) - 1 + n, d = +s.slice(8, 10)
  return new Date(Date.UTC(y, m, Math.min(d, new Date(Date.UTC(y, m + 1, 0)).getUTCDate()))).toISOString().slice(0, 10)
}
const short = s => `${MON[+s.slice(5, 7) - 1]} ${+s.slice(8, 10)}, ${s.slice(0, 4)}`
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
const FROM = '2026-07-01' // Financials shows invoices from July 2026

// Issue dates of a workspace's subscription invoices, oldest first, from its own start and renewal dates
function billingDates(s) {
  const step = s.interval === 'Annual' ? 12 : 1
  // New since July: billed from the start date, then every 30 days (or 365), the same renewal dates as Subscriptions
  if (s.since >= FROM && s.status !== 'Cancelled') { const out = []; for (let d = s.since; d <= TODAY; d = addDays(d, step === 12 ? 365 : 30)) out.push(d); return out }
  let last
  if (s.status === 'Cancelled') { last = s.since; while (addMonths(last, step) < s.endsAt) last = addMonths(last, step) }
  else last = s.status === 'Grace period' ? s.renews : addMonths(s.renews, -step)
  const out = []
  if (last < s.since) last = s.since
  for (let d = last; d >= s.since && (d >= FROM || !out.length); d = addMonths(d, -step)) out.unshift(d)
  return out
}

// Each story gets the first workspace that matches exactly, otherwise one with the same plan, interval and status
const STORY = {}
for (const role of ROLES) {
  const s = SUBSCRIPTIONS.find(x => fits(x, role, true)) || SUBSCRIPTIONS.find(x => fits(x, role, false))
  if (!s) continue
  taken.add(s.id)
  STORY[role[0]] = { s, card: role[6], dates: billingDates(s) }
}
const idOf = key => STORY[key]?.s.id
// The workspace behind a story (Promo Codes uses this for its seeded examples)
export const storyWs = key => (STORY[key] ? { id: STORY[key].s.id, name: STORY[key].s.name } : null)

// directory: [name, plan, interval, seats, add-ons {id: qty}, admin, email, card, subscription, net terms days]
const WS = Object.fromEntries(Object.values(STORY).map(({ s, card }) => {
  const addons = {}
  s.addons.forEach(a => (addons[a.id] = (addons[a.id] || 0) + 1))
  return [s.id, [s.name, s.plan, s.interval.toUpperCase(), s.seats.paid, addons, s.owner, s.email, card, s, 0]]
}))
export const WORKSPACE_LIST = Object.entries(WS).map(([id, w]) => ({ id, name: w[0], plan: w[1] }))

// Mid-period changes: when they happened (inside the workspace's own billing period) and what was billed before
const lastOf = key => STORY[key]?.dates[STORY[key].dates.length - 1]
const nthLast = (key, k) => STORY[key]?.dates[STORY[key].dates.length - 1 - k]
const CHANGES = {}
const change = (key, start, offset, before) => { if (idOf(key) && start) CHANGES[idOf(key)] = { at: addDays(start, offset), start, before } }
const minus = (addons, id) => Object.fromEntries(Object.entries(addons).filter(([k]) => k !== id))
change('upgrade', nthLast('upgrade', 1), 10, () => ({ plan: 'Growth' }))
change('seats-added', nthLast('seats-added', 1), 12, w => ({ seats: Math.max(planById(w[1]).freeSeats, w[3] - 3) }))
change('growth-annual', lastOf('growth-annual'), 7, w => ({ addons: minus(w[4], 'IDX Pro') }))
change('idx-added', nthLast('idx-added', 1), 12, w => ({ addons: minus(w[4], 'IDX Core') }))
change('idx-added-2', nthLast('idx-added-2', 2), 5, w => ({ addons: minus(w[4], 'IDX Core') }))

// Promo codes used on invoices (same codes and invoices as Promo Codes). Plan promos discount the base plan line
// of the workspace's first invoice.
const PLAN_PROMOS = {
  [idOf('autumn-growth')]: { code: 'AUTUMN26', pct: 20 },
  [idOf('autumn-broker')]: { code: 'AUTUMN26', pct: 20 },
  [idOf('broker10')]: { code: 'BROKER10', pct: 10 },
  [idOf('welcome')]: { code: 'WELCOME100', full: true }
}

function build() {
  const list = []
  Object.entries(WS).forEach(([wsId, w]) => {
    const [, plan, interval, seats, addons, , , , s] = w
    const step = interval === 'ANNUAL' ? 12 : 1
    const ch = CHANGES[wsId]
    billingDates(s).forEach((issued, n) => {
      const end = addDays(addMonths(issued, step), -1)
      const period = `${short(issued)} – ${short(end)}`
      // Before a mid-period change the workspace was billed for what it had then
      const snap = ch && issued < ch.at ? ch.before(w) : {}
      const lines = subscriptionLines(snap.plan || plan, interval, snap.seats || seats, snap.addons || addons, period)
      const isNew = n === 0 && issued === s.since
      list.push(make(wsId, issued, isNew ? 'New subscription' : 'Renewal', lines, { ...snap, period, promo: isNew ? PLAN_PROMOS[wsId] || null : null }))
    })
  })

  // Mid-period invoices: charged for the remaining days of the period only
  const tail = (start, at, months = 1) => { const end = addDays(addMonths(start, months), -1); return { end, days: daysBetween(at, end) + 1, period: `${short(at)} – ${short(end)}` } }
  const up = CHANGES[idOf('upgrade')]
  if (up && up.at <= TODAY) {
    const { days, period } = tail(up.start, up.at), g = planById('Growth'), b = planById('Brokerage'), seats = WS[idOf('upgrade')][3]
    const credit = Math.max(0, seats - g.freeSeats) - Math.max(0, seats - b.freeSeats)
    const lines = [{ desc: 'Brokerage plan · prorated', detail: `Upgrade from Growth · ${period} (${days} of 30 days)`, qty: 1, unit: cents((b.price - g.price) * days / 30) }]
    if (credit > 0) lines.push({ desc: 'Extra seats · credit', detail: `${credit} fewer extra seats on Brokerage (${b.freeSeats} included) · ${days} of 30 days`, qty: credit, unit: -cents(35 * days / 30) })
    list.push(make(idOf('upgrade'), up.at, 'Plan change', lines, { period }))
  }
  const se = CHANGES[idOf('seats-added')]
  if (se && se.at <= TODAY) {
    const { days, period } = tail(se.start, se.at)
    list.push(make(idOf('seats-added'), se.at, 'Extra seats', [{ desc: 'Extra seats · prorated', detail: `3 seats added · ${period}`, qty: 3, unit: cents(35 * days / 30) }], { period }))
  }
  const ga = CHANGES[idOf('growth-annual')]
  if (ga && ga.at <= TODAY) {
    const { end, days, period } = tail(ga.start, ga.at, 12)
    list.push(make(idOf('growth-annual'), ga.at, 'Add-on', [{ desc: 'IDX Pro · prorated', detail: `Activated ${short(ga.at)} · annual term to ${short(end)}`, qty: 1, unit: cents(349 * 10 * days / 365) }], { period }))
  }
  // IDX Core bought mid-period with IDXLAUNCH: prorated now, in full from the next renewal
  for (const key of ['idx-added', 'idx-added-2']) {
    const c = CHANGES[idOf(key)]
    if (!c || c.at > TODAY) continue
    const { days, period } = tail(c.start, c.at)
    list.push(make(idOf(key), c.at, 'Add-on', [{ desc: 'IDX Core · prorated', detail: `Activated ${period}`, qty: 1, unit: cents(199 * days / 30) }], { period, promo: { code: 'IDXLAUNCH', off: 50 } }))
  }
  // An add-on activated in error and voided the same day
  const b10 = lastOf('broker10')
  if (b10) {
    const at = addDays(b10, 1)
    if (at <= TODAY) { const { days, period } = tail(b10, at); list.push(make(idOf('broker10'), at, 'Add-on', [{ desc: 'IDX Core · prorated', detail: `Activated ${period}`, qty: 1, unit: cents(199 * days / 30) }], { period })) }
  }

  // Payment outcomes that are not a clean first-attempt success
  const latest = (id, type) => list.filter(i => i.wsId === id && (!type || i.type === type)).sort((a, b) => (a.issued < b.issued ? 1 : -1))[0]
  const set = (inv, patch) => inv && Object.assign(inv, patch)
  const failedAttempt = (at, reason) => ({ at, ok: false, reason })
  const pd = STORY['past-due']?.s
  if (pd) {
    const inv = latest(pd.id)
    set(inv, { status: 'Failed', paidAt: null, nextRetry: pd.nextRetry, failure: 'Card declined · insufficient funds',
      attempts: [inv.issued, addDays(inv.issued, 2)].filter(d => d <= TODAY).map(d => failedAttempt(d, 'Card declined · insufficient funds')) })
  }
  const ch = STORY.churned?.s
  if (ch) {
    const inv = latest(ch.id)
    set(inv, { status: 'Failed', paidAt: null, failure: 'Card expired',
      attempts: [0, 3, 7, 14].map(n => addDays(inv.issued, n)).filter(d => d <= ch.endsAt).map(d => failedAttempt(d, 'Card expired')) })
  }
  const ent = latest(idOf('enterprise'))
  if (ent && addDays(ent.issued, 2) <= TODAY) set(ent, { paidAt: addDays(ent.issued, 2), attempts: [failedAttempt(ent.issued, 'Card declined · do not honor'), { at: addDays(ent.issued, 2), ok: true }] })
  const i2 = latest(idOf('idx-added-2'), 'Renewal')
  if (i2 && addDays(i2.issued, 1) <= TODAY) set(i2, { paidAt: addDays(i2.issued, 1), attempts: [failedAttempt(i2.issued, 'Card declined · do not honor'), { at: addDays(i2.issued, 1), ok: true }] })
  set(latest(idOf('broker10'), 'Add-on'), { status: 'Void', paidAt: null, attempts: [], voidReason: 'Add-on activated in error and removed the same day' })

  list.forEach(i => {
    i.amountPaid = i.status === 'Paid' ? i.total : 0
    i.amountDue = ['Open', 'Failed'].includes(i.status) ? i.total : 0
    i.overdue = i.amountDue > 0 && i.due < TODAY
  })
  return list.sort((a, b) => (a.issued < b.issued ? 1 : a.issued > b.issued ? -1 : a.id < b.id ? 1 : -1))
}

export const INVOICES = build()

// Payment timeline for the invoice detail panel.
export function invoiceTimeline(i) {
  const ev = [{ at: i.issued, tone: 'info', text: 'Invoice finalized and sent to ' + i.email }]
  i.attempts.forEach((a, n) => ev.push({
    at: a.at, tone: a.ok ? 'ok' : 'bad',
    text: a.ok ? (a.reason || `Payment succeeded · ${i.pm}`) : `Payment attempt ${n + 1} failed · ${a.reason}`
  }))
  if (i.nextRetry) ev.push({ at: i.nextRetry, tone: 'warn', text: 'Next automatic retry scheduled' })
  if (i.status === 'Failed') ev.push({ at: i.attempts[i.attempts.length - 1].at, tone: 'bad', text: 'Dunning exhausted · subscription canceled' })
  if (i.status === 'Open') ev.push({ at: i.due, tone: 'info', text: `Card will be charged on the due date · ${i.pm}` })
  if (i.voidReason) ev.push({ at: i.issued, tone: '', text: `Voided · ${i.voidReason}` })
  return ev
}

// Churn & retention (mock). Voluntary/involuntary and reasons are seeded until exit-survey and dunning data exist.
export const CANCEL_REASONS = [
  { reason: 'Switched to a competitor', n: 32 },
  { reason: 'Too expensive', n: 24 },
  { reason: 'No longer in real estate', n: 18 },
  { reason: 'Missing features', n: 14 },
  { reason: 'Payment failure', n: 8 },
  { reason: 'Other', n: 4 }
]
export const CHURN_SPLIT = { voluntary: 64, involuntary: 36 }
// Reactivations per period (same windows as the period picker)
export const REACTIVATIONS = { mtd: 1, d30: 3, d90: 7, ytd: 19 }
export const COHORTS = [
  { label: 'Apr 2026', v: [100, 96, 92, 88, 84, 80] },
  { label: 'May 2026', v: [100, 98, 94, 90, 86] },
  { label: 'Jun 2026', v: [100, 96, 92, 88] },
  { label: 'Jul 2026', v: [100, 101, 97] },
  { label: 'Aug 2026', v: [100, 98] },
  { label: 'Sep 2026', v: [100] }
]

export { PLANS, ADDONS }
