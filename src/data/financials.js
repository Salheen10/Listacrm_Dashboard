// Financials read model (mock).
// Every invoice is tied to a workspace and snapshots what the workspace was billed for at issue time:
// plan, billing interval, seats (included and extra) and add-ons. Amounts are integer cents.
// KPIs and MRR charts come from the Executive Overview snapshot so both pages reconcile.
import { PLANS, ADDONS, planById, addonById } from './catalog'

export const TODAY = '2026-10-07'

export const INVOICE_STATUSES = [
  { id: 'Paid', tone: 'ok', help: 'Payment succeeded. The invoice is settled.' },
  { id: 'Open', tone: 'info', help: 'Finalized and not yet due. Card invoices are charged on the due date; invoiced customers pay by transfer.' },
  { id: 'Past due', tone: 'warn', help: 'The due date has passed and payment has not succeeded. Automatic retries (dunning) are still running.' },
  { id: 'Failed', tone: 'bad', help: 'All payment retries failed. Dunning is exhausted and the subscription was canceled or suspended.' },
  { id: 'Refunded', tone: '', help: 'The payment was returned to the customer, fully or partly.' },
  { id: 'Void', tone: '', help: 'Canceled before payment. A void invoice is not owed and is excluded from revenue.' }
]
export const statusTone = s => (INVOICE_STATUSES.find(x => x.id === s) || {}).tone || ''
export const statusHelp = s => (INVOICE_STATUSES.find(x => x.id === s) || {}).help || ''

export const INVOICE_TYPES = [
  { id: 'New subscription', help: 'First invoice of a new subscription.' },
  { id: 'Renewal', help: 'Recurring invoice for the next billing period: plan, extra seats and active add-ons.' },
  { id: 'Plan change', help: 'Prorated charge when a workspace upgrades its plan mid-period.' },
  { id: 'Extra seats', help: 'Prorated charge for seats added above the plan’s included seats.' },
  { id: 'Add-on', help: 'Prorated charge for an add-on activated mid-period.' }
]
export const typeHelp = t => (INVOICE_TYPES.find(x => x.id === t) || {}).help || ''

const SEAT = addonById('Extra Seat')

// Workspace directory: [name, plan, interval, seats, add-ons {id: qty}, admin, email, card, anchor day, first month, net terms days]
// first month is the 0-based month the subscription started (6 = Jul 2026); months before it have no invoices.
const WS = {
  'WS-10008': ['Lighthouse Realty', 'Solo', 'MONTHLY', 1, { 'Extra Microsite': 1 }, 'Nour Fathy', 'nour.fathy@lighthouse-realty.example', 'Visa •• 4242', 5, 9, 0],
  'WS-10009': ['Cedar Homes', 'Solo', 'ANNUAL', 1, { 'IDX Core': 1 }, 'Amr Samir', 'amr.samir@cedar-homes.example', 'Mastercard •• 5100', 22, 6, 0],
  'WS-10011': ['Sahara Estates', 'Solo', 'MONTHLY', 1, {}, 'Rana Hany', 'rana.hany@sahara-estates.example', 'Visa •• 0341', 12, 6, 0],
  'WS-10012': ['Coral Bay Realty', 'Solo', 'MONTHLY', 1, { 'IDX Core': 1 }, 'Hany Lotfy', 'hany.lotfy@coralbay-realty.example', 'Visa •• 7781', 2, 6, 0],
  'WS-20001': ['Green Valley Homes', 'Growth', 'MONTHLY', 5, { 'IDX Core': 1 }, 'Omar Farouk', 'omar.farouk@greenvalley-homes.example', 'Visa •• 1881', 4, 9, 0],
  'WS-20002': ['Elite HomeTeam', 'Growth', 'ANNUAL', 3, { 'IDX Pro': 1, 'Extra Microsite': 1 }, 'Sara Mansour', 'sara.mansour@elite-hometeam.example', 'Amex •• 3005', 14, 6, 0],
  'WS-20003': ['Trust Brokers', 'Growth', 'MONTHLY', 4, {}, 'Mona Adel', 'mona.adel@trust-brokers.example', 'Visa •• 6620', 8, 6, 0],
  'WS-20009': ['Capital Brokers', 'Brokerage', 'MONTHLY', 6, { 'IDX Pro': 1 }, 'Tarek Salem', 'tarek.salem@capital-brokers.example', 'Mastercard •• 9014', 18, 6, 0],
  'WS-20013': ['Amber Properties', 'Growth', 'MONTHLY', 3, { 'Extra Microsite': 2 }, 'Youssef Karim', 'youssef.karim@amber-properties.example', 'Visa •• 2290', 6, 6, 0],
  'WS-20021': ['Skyline Realty', 'Growth', 'MONTHLY', 4, { 'IDX Core': 1 }, 'Laila Gamal', 'laila.gamal@skyline-realty.example', 'Visa •• 0019', 3, 6, 0],
  'WS-30003': ['Summit Brokers', 'Brokerage', 'MONTHLY', 12, { 'IDX Pro': 1, 'Extra Microsite': 2 }, 'Khaled Nabil', 'khaled.nabil@summit-brokers.example', 'Amex •• 1007', 9, 6, 0],
  'WS-30007': ['Crown Realty', 'Brokerage', 'ANNUAL', 8, { 'IDX Core': 1 }, 'Dina Aziz', 'dina.aziz@crown-realty.example', 'Bank transfer', 27, 8, 30],
  'WS-30009': ['Vista Properties', 'Brokerage', 'MONTHLY', 5, { 'IDX Pro': 1 }, 'Salma Reda', 'salma.reda@vista-properties.example', 'Visa •• 4410', 15, 6, 0],
  'WS-40001': ['Pearl Real Estate', 'Enterprise', 'ANNUAL', 40, { 'IDX Pro': 1, 'Extra Microsite': 10 }, 'Hossam Wahba', 'hossam.wahba@pearl-realestate.example', 'Bank transfer', 15, 6, 30],
  'WS-40002': ['Nile Crest Group', 'Enterprise', 'MONTHLY', 25, { 'IDX Pro': 1, 'Extra Microsite': 4 }, 'Mai Sherif', 'mai.sherif@nilecrest-group.example', 'Bank transfer', 1, 6, 30]
}

export const WORKSPACE_LIST = Object.entries(WS).map(([id, w]) => ({ id, name: w[0], plan: w[1] }))

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const addDays = (s, n) => {
  const t = new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10) + n))
  return t.toISOString().slice(0, 10)
}
const short = s => `${MON[+s.slice(5, 7) - 1]} ${+s.slice(8, 10)}, ${s.slice(0, 4)}`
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
  const discount = extra.promo ? { code: extra.promo.code, amount: Math.round(subtotal * extra.promo.pct / 100) } : null
  const total = subtotal - (discount ? discount.amount : 0)
  const net = w[10]
  const due = addDays(issued, net)
  const id = `INV-${issued.replace(/-/g, '')}-${hash(wsId + issued + type)}`
  const p = planById(plan)
  return {
    id, stripeId: 'in_1Q' + hash(id) + hash(id + 'x'), wsId, workspace: w[0], admin: w[5], email: w[6], pm: w[7],
    plan, interval, seats: { total: seats, included: p.freeSeats, extra: Math.max(0, seats - p.freeSeats) },
    addons: Object.entries(addons).filter(([id]) => id !== 'Extra Seat').map(([id, qty]) => ({ id, qty })),
    type, lines, subtotal, discount, tax: 0, total, issued, due, terms: net ? `Net ${net}` : 'Charged automatically',
    period: extra.period || '', status: 'Paid', paidAt: issued, attempts: [{ at: issued, ok: true }],
    refund: null, voidReason: null, nextRetry: null, failure: null
  }
}

function build() {
  const list = []
  Object.entries(WS).forEach(([wsId, w]) => {
    const [, plan, interval, seats, addons, , , , day, first] = w
    if (interval === 'MONTHLY') {
      for (let m = first; m <= 9; m++) {
        const issued = iso(2026, m, day)
        if (issued > TODAY) continue
        if (wsId === 'WS-10011' && m === 9) continue // churned after failed September payment
        const end = addDays(iso(2026, m + 1, day), -1)
        const period = `${short(issued)} – ${short(end)}`
        // Capital Brokers was on Growth until its September upgrade.
        const snap = wsId === 'WS-20009' && m < 8 ? { plan: 'Growth', seats: 6 } : {}
        const p = snap.plan || plan
        const lines = subscriptionLines(p, interval, snap.seats || seats, addons, period)
        const promo = wsId === 'WS-20001' && m === first ? { code: 'AUTUMN26', pct: 20 } : null
        list.push(make(wsId, issued, m === first && first > 6 ? 'New subscription' : 'Renewal', lines, { ...snap, period, promo }))
      }
    } else {
      const issued = iso(2026, first === 6 ? 7 : first, day) // annual renewals fall in Aug–Sep
      const end = addDays(iso(2027, first === 6 ? 7 : first, day), -1)
      const period = `${short(issued)} – ${short(end)}`
      list.push(make(wsId, issued, 'Renewal', subscriptionLines(plan, interval, seats, addons, period), { period }))
    }
  })

  // Mid-period changes
  list.push(make('WS-20009', '2026-09-04', 'Plan change', [
    { desc: 'Brokerage plan · prorated', detail: 'Upgrade from Growth · Sep 4 – Sep 17, 2026 (14 of 30 days)', qty: 1, unit: cents((399 - 179) * 14 / 30) },
    { desc: 'Extra seats · credit', detail: '2 fewer extra seats on Brokerage (5 included) · 14 of 30 days', qty: 2, unit: -cents(35 * 14 / 30) }
  ], { period: 'Sep 4 – Sep 17, 2026' }))
  list.push(make('WS-30003', '2026-09-21', 'Extra seats', [
    { desc: 'Extra seats · prorated', detail: '3 seats added · Sep 21 – Oct 8, 2026', qty: 3, unit: cents(35 * 18 / 30) }
  ], { period: 'Sep 21 – Oct 8, 2026' }))
  list.push(make('WS-20002', '2026-08-20', 'Add-on', [
    { desc: 'IDX Pro · prorated', detail: 'Activated Aug 20 · annual term to Aug 13, 2027', qty: 1, unit: cents(349 * 10 * 358 / 365) }
  ], { period: 'Aug 20, 2026 – Aug 13, 2027' }))
  list.push(make('WS-30009', '2026-09-02', 'Add-on', [
    { desc: 'IDX Core · prorated', detail: 'Activated Sep 2 · Sep 2 – Sep 14, 2026', qty: 1, unit: cents(199 * 13 / 30) }
  ], { period: 'Sep 2 – Sep 14, 2026' }))

  // Payment outcomes that are not a clean first-attempt success
  const find = (ws, issued, type) => list.find(i => i.wsId === ws && i.issued === issued && (!type || i.type === type))
  const set = (inv, patch) => inv && Object.assign(inv, patch)
  const failedAttempt = (at, reason) => ({ at, ok: false, reason })

  set(find('WS-20021', '2026-10-03'), {
    status: 'Past due', paidAt: null, nextRetry: '2026-10-08', failure: 'Card declined · insufficient funds',
    attempts: [failedAttempt('2026-10-03', 'Card declined · insufficient funds'), failedAttempt('2026-10-05', 'Card declined · insufficient funds')]
  })
  set(find('WS-10011', '2026-09-12'), {
    status: 'Failed', paidAt: null, failure: 'Card expired',
    attempts: ['2026-09-12', '2026-09-15', '2026-09-19', '2026-09-26'].map(d => failedAttempt(d, 'Card expired'))
  })
  set(find('WS-40002', '2026-09-01'), {
    status: 'Past due', paidAt: null, nextRetry: null, failure: 'Awaiting bank transfer', attempts: []
  })
  set(find('WS-40002', '2026-10-01'), { status: 'Open', paidAt: null, attempts: [] })
  set(find('WS-30007', '2026-09-27'), { status: 'Open', paidAt: null, attempts: [] })
  set(find('WS-40001', '2026-08-15'), { paidAt: '2026-09-09', attempts: [{ at: '2026-09-09', ok: true, reason: 'Bank transfer received' }] })
  set(find('WS-20003', '2026-08-08'), { status: 'Refunded', refund: { at: '2026-08-11', amount: null, reason: 'Duplicate charge after a card update' } })
  set(find('WS-20013', '2026-10-06'), {
    paidAt: '2026-10-07', attempts: [failedAttempt('2026-10-06', 'Card declined · do not honor'), { at: '2026-10-07', ok: true }]
  })
  set(find('WS-30009', '2026-09-02', 'Add-on'), { status: 'Void', paidAt: null, attempts: [], voidReason: 'Add-on activated in error and removed the same day' })

  list.forEach(i => {
    if (i.refund && i.refund.amount == null) i.refund.amount = i.total
    i.amountPaid = i.status === 'Paid' ? i.total : i.status === 'Refunded' ? i.total - i.refund.amount : 0
    i.amountDue = ['Open', 'Past due', 'Failed'].includes(i.status) ? i.total : 0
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
  if (i.status === 'Past due' && !i.attempts.length) ev.push({ at: i.due, tone: 'warn', text: 'Due date passed · bank transfer not received' })
  if (i.status === 'Open') ev.push({ at: i.due, tone: 'info', text: i.terms === 'Charged automatically' ? 'Card will be charged on the due date' : 'Payment expected by bank transfer' })
  if (i.refund) ev.push({ at: i.refund.at, tone: '', text: `Refunded · ${i.refund.reason}` })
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
export const REACTIVATIONS = 3
export const COHORTS = [
  { label: 'Apr 2026', v: [100, 96, 92, 88, 84, 80] },
  { label: 'May 2026', v: [100, 98, 94, 90, 86] },
  { label: 'Jun 2026', v: [100, 96, 92, 88] },
  { label: 'Jul 2026', v: [100, 101, 97] },
  { label: 'Aug 2026', v: [100, 98] },
  { label: 'Sep 2026', v: [100] }
]

export { PLANS, ADDONS }
