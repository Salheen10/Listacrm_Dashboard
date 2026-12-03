// Enterprise & sales read model (mock).
// Leads come from the Enterprise plan request form (contact step + brokerage step).
// Pipeline (CRM-style): New → Contacted → Quotation sent → Won, or Lost with a reason.
// Every lead change is written to its activity log and its audit trail by the store.
import { PLANS, ADDONS, planById, addonById } from './catalog'

export const NOW = '2026-10-07T12:00'
export const TODAY = NOW.slice(0, 10)
export const ACTOR = 'Ops Admin'

export const STAGES = [
  { id: 'new', label: 'New', tone: 'info', accent: 'info', help: 'Submitted the Enterprise plan form. Nobody has reached out yet.' },
  { id: 'contacted', label: 'Contacted', tone: 'warn', accent: 'warning', help: 'An operator has reached the broker by phone or email and is qualifying the request.' },
  { id: 'quote', label: 'Quotation sent', tone: 'purple', accent: 'purple', help: 'A quotation was sent to the broker (outside Lista) and marked as sent. Waiting for an answer.' },
  { id: 'won', label: 'Won', tone: 'ok', accent: 'success', help: 'The broker accepted a quotation. The workspace is being set up.' },
  { id: 'lost', label: 'Lost', tone: 'bad', accent: 'danger', help: 'Closed without a deal. A reason is required; open quotations are declined.' }
]
export const OPEN_STAGES = ['new', 'contacted', 'quote']
export const stageById = id => STAGES.find(s => s.id === id)

export const LOST_REASONS = ['Chose a competitor', 'Price too high', 'No budget this year', 'Not a fit (too small)', 'No response', 'Other']

export const OPERATORS = [
  { id: 'mm', name: 'Mina Magdy', initials: 'MM' },
  { id: 'oa', name: 'Ops Admin', initials: 'OA' },
  { id: 'sn', name: 'Sara Nabil', initials: 'SN' }
]
export const operatorById = id => OPERATORS.find(o => o.id === id)

export const COUNTRIES = [
  { code: 'US', name: 'United States', dial: '+1' },
  { code: 'CA', name: 'Canada', dial: '+1' },
  { code: 'GB', name: 'United Kingdom', dial: '+44' },
  { code: 'AE', name: 'United Arab Emirates', dial: '+971' },
  { code: 'SA', name: 'Saudi Arabia', dial: '+966' },
  { code: 'EG', name: 'Egypt', dial: '+20' }
]
export const countryByCode = c => COUNTRIES.find(x => x.code === c)

// Opportunity priority, picked from a tag menu (Figma: "Priority tag" + "Priority menu"). Stored as 3/2/1 (0 = none) so lists sort High first.
export const PRIORITIES = [
  { v: 3, id: 'high', label: 'High', help: 'Hot: act first' },
  { v: 2, id: 'warm', label: 'Warm', help: 'Interested, normal pace' },
  { v: 1, id: 'cold', label: 'Cold', help: 'Low interest or long term' },
]
export const priorityOf = v => PRIORITIES.find(p => p.v === v) || null
export const SOURCES = ['Enterprise plan form', 'Pricing page', 'Referral', 'Sales call', 'Event', 'Partner']
export const MANUAL_SOURCES = ['Sales call', 'Referral', 'Event', 'Partner', 'Pricing page']

const I = {
  call: 'M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.6 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.6 3.6a1 1 0 0 1-.25 1z',
  email: 'M4 6h16v12H4zM4 7l8 6 8-6',
  meeting: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  note: 'M6 3h9l3 3v15H6zM9 11h6M9 15h6',
  todo: 'M5 12l4 4 10-10',
  quote: 'M7 3h8l4 4v14H7zM10 12h6M10 16h6M10 8h2'
}
export const ICONS = I
// Logged in the history (what happened)
export const ACTIVITY_TYPES = [
  { id: 'call', label: 'Call', icon: I.call },
  { id: 'email', label: 'Email', icon: I.email },
  { id: 'meeting', label: 'Meeting', icon: I.meeting },
  { id: 'note', label: 'Note', icon: I.note }
]
// Scheduled for later (what must happen next)
export const TODO_TYPES = [
  { id: 'call', label: 'Call', icon: I.call },
  { id: 'email', label: 'Email', icon: I.email },
  { id: 'meeting', label: 'Meeting', icon: I.meeting },
  { id: 'todo', label: 'To-do', icon: I.todo }
]
export const SYSTEM_TYPES = { created: 'Request submitted', stage: 'Stage changed', assign: 'Owner assigned', quote: 'Quotation' }

/* ---------- Quotation pricing (integer cents) ---------- */
export const ENTERPRISE = planById('Enterprise') // $1,200 / month, 20 seats included
export const SEAT = addonById('Extra Seat') // $35 / seat / month
export const MAX_DISCOUNT = 30, APPROVAL_DISCOUNT = 15
export const INTERVALS = { monthly: { label: 'Monthly', per: 'month', k: 1 }, annual: { label: 'Annual', per: 'year', k: 10 } } // annual = 10 × monthly (2 months free)

// Products an opportunity can include (from the catalog): one plan + any add-ons, each with a quantity.
export const PRODUCTS = [
  ...PLANS.map(p => ({ id: p.id, kind: 'plan', label: `${p.id} plan`, price: p.price, includes: p.freeSeats, unitLabel: 'subscription' })),
  ...ADDONS.map(a => ({ id: a.id, kind: 'addon', label: a.id, price: a.price, unitLabel: a.id === 'Extra Seat' ? 'seat' : a.id === 'Extra Microsite' ? 'microsite' : 'add-on' }))
]
export const productById = id => PRODUCTS.find(p => p.id === id)
// Seats = seats included in the plan line + Extra Seat quantity
export const seatsOf = lines => (lines || []).reduce((s, l) => { const p = productById(l.id); return s + (!p ? 0 : p.kind === 'plan' ? p.includes * l.qty : l.id === 'Extra Seat' ? l.qty : 0) }, 0)
// Each line has its own billing period (monthly | annual = 10 × monthly) and its own discount:
// discType 'pct' (percent of the line) or 'amount' (USD off the line, per billing period). Amounts in integer cents.
export const DISC_TYPES = { pct: { label: '%', name: 'Percent' }, amount: { label: '$', name: 'Amount' } }
export const lineDiscount = (l, gross) => {
  const v = Number(l.disc) || 0
  if (v <= 0) return 0
  return Math.min(gross, l.discType === 'amount' ? Math.round(v * 100) : Math.round(gross * v / 100))
}
export const discLabelOf = (l, discount) => (discount ? (l.discType === 'amount' ? `−$${Number(l.disc).toLocaleString('en-US')}` : `−${Number(l.disc)}%`) : '')
export function linesTotals(lines) {
  const out = (lines || []).filter(l => productById(l.id) && l.qty > 0).map(l => {
    const p = productById(l.id), iv = INTERVALS[l.interval] ? l.interval : 'monthly', k = INTERVALS[iv].k
    const gross = l.qty * p.price * 100 * k, discount = lineDiscount(l, gross)
    return { id: l.id, interval: iv, per: INTERVALS[iv].per, desc: p.label, detail: `${INTERVALS[iv].label} · ${p.kind === 'plan' ? `includes ${p.includes} seat${p.includes === 1 ? '' : 's'}` : `per ${p.unitLabel}`}`, qty: l.qty, unit: p.price * 100 * k, gross, discount, discLabel: discLabelOf(l, discount), pct: gross ? discount / gross * 100 : 0, amount: gross - discount }
  })
  const part = iv => { const ls = out.filter(l => l.interval === iv); const sub = ls.reduce((s, l) => s + l.gross, 0), disc = ls.reduce((s, l) => s + l.discount, 0); return { subtotal: sub, discount: disc, total: sub - disc } }
  const monthly = part('monthly'), annual = part('annual')
  return { lines: out, monthly, annual, subtotal: monthly.subtotal + annual.subtotal, discount: monthly.discount + annual.discount, total: monthly.total + annual.total, mrr: monthly.total + Math.round(annual.total / 12) }
}
// "$1,200.00 / month + $79,370.00 / year" (only the parts that exist)
export const priceLabel = (t, fmt) => [t.monthly.total && `${fmt(t.monthly.total)} / month`, t.annual.total && `${fmt(t.annual.total)} / year`].filter(Boolean).join(' + ') || fmt(0)
// Opportunity value with its own billing period, no conversion: "$16,845 /mo", "$168,450 /yr" or "$1,200 /mo + $79,370 /yr"
const usd0 = c => '$' + Math.round(c / 100).toLocaleString('en-US')
export const valueShort = t => [t.monthly.total && `${usd0(t.monthly.total)} /mo`, t.annual.total && `${usd0(t.annual.total)} /yr`].filter(Boolean).join(' + ') || '$0'
export const sumValues = list => list.reduce((a, t) => ({ monthly: { total: a.monthly.total + t.monthly.total }, annual: { total: a.annual.total + t.annual.total } }), { monthly: { total: 0 }, annual: { total: 0 } })
export const billingLabel = lines => { const s = new Set((lines || []).map(l => l.interval || 'monthly')); return s.size > 1 ? 'Monthly + annual' : s.has('annual') ? 'Annual' : 'Monthly' }
// An uploaded quotation keeps only what the file says: total value, its billing period and the discount.
// value: { amount (USD, before discount), interval: 'monthly' | 'annual', disc, discType: 'pct' | 'amount' }
export function valueTotals(v = {}) {
  const iv = INTERVALS[v.interval] ? v.interval : 'monthly', gross = Math.max(0, Math.round((Number(v.amount) || 0) * 100)), discount = lineDiscount(v, gross)
  const line = { id: 'file', interval: iv, per: INTERVALS[iv].per, desc: 'Total in the file', detail: `${INTERVALS[iv].label} billing`, qty: 1, unit: gross, gross, discount, discLabel: discLabelOf(v, discount), pct: gross ? discount / gross * 100 : 0, amount: gross - discount }
  const none = { subtotal: 0, discount: 0, total: 0 }, part = { subtotal: gross, discount, total: gross - discount }
  const monthly = iv === 'monthly' ? part : none, annual = iv === 'annual' ? part : none
  return { lines: gross ? [line] : [], monthly, annual, subtotal: gross, discount, total: gross - discount, mrr: monthly.total + Math.round(annual.total / 12) }
}
export const quoteTotals = q => (q.source === 'upload' ? valueTotals(q.value) : linesTotals(q.lines))
export const quoteBilling = q => (q.source === 'upload' ? INTERVALS[(q.value || {}).interval || 'monthly'].label : billingLabel(q.lines))
// Short description for cards, notes and activity: "467 seats · Monthly" or "Annual · uploaded file"
export const quoteSummary = q => (q.source === 'upload' ? `${quoteBilling(q)} · uploaded file` : `${q.seats} seats · ${billingLabel(q.lines)}`)
export const defaultLines = (agents, interval = 'monthly') => [{ id: 'Enterprise', qty: 1, interval }, ...(agents > 20 ? [{ id: 'Extra Seat', qty: agents - 20, interval }] : [])]
export const QUOTE_STATUS = { draft: { label: 'Draft', tone: '' }, sent: { label: 'Sent', tone: 'purple' }, accepted: { label: 'Accepted', tone: 'ok' }, declined: { label: 'Declined', tone: 'bad' }, expired: { label: 'Expired', tone: 'warn' } }

// A quotation made outside Lista: one PDF, Word or Excel file, kept with the opportunity as is.
export const QUOTE_FILE_RULES = { maxMb: 10, accept: '.pdf,.doc,.docx,.xls,.xlsx', exts: ['pdf', 'doc', 'docx', 'xls', 'xlsx'] }
export const FILE_RULES = { maxMb: 10, maxFiles: 10, accept: '.pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg', exts: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'png', 'jpg', 'jpeg'] }

// [first, last, email, country, brokerage, brokerEmail, phone, offices, agents, source, stage, operator, submitted]
const RAW = [
  ['Passel', 'Hamed', 'passel@riversrealty.example', 'US', 'Chancellor Rivers Realty', 'broker@riversrealty.example', '(555) 201-4410', 12, 467, 'Enterprise plan form', 'new', null, '2026-10-01T09:20'],
  ['Burton', 'Velazquez', 'burton@ulricgates.example', 'US', 'Ulric Gates Properties', 'ops@ulricgates.example', '(555) 309-1188', 18, 748, 'Pricing page', 'new', null, '2026-09-30T15:05'],
  ['Summer', 'Foreman', 'summer@kamalpena.example', 'CA', 'Kamal Pena Group', 'broker@kamalpena.example', '(416) 555-0137', 9, 361, 'Enterprise plan form', 'new', 'sn', '2026-09-19T11:40'],
  ['Omar', 'Hafez', 'omar@nilegate.example', 'EG', 'Nile Gate Realty', 'broker@nilegate.example', '100 555 2231', 6, 142, 'Referral', 'new', null, '2026-10-05T13:10'],
  ['Layla', 'Haddad', 'layla@palmcrest.example', 'AE', 'Palm Crest Properties', 'office@palmcrest.example', '50 555 7712', 4, 96, 'Enterprise plan form', 'new', null, '2026-10-06T08:45'],
  ['Mohamed', 'Gamal', 'mohamed@cairoheights.example', 'EG', 'Cairo Heights Brokerage', 'broker@cairoheights.example', '122 555 9031', 5, 120, 'Sales call', 'contacted', 'mm', '2026-09-24T10:00'],
  ['Martha', 'Sampson', 'martha@shanabryant.example', 'US', 'Shana Bryant Homes', 'broker@shanabryant.example', '(555) 443-8120', 10, 366, 'Enterprise plan form', 'contacted', 'oa', '2026-09-15T16:20'],
  ['Faisal', 'Al Harbi', 'faisal@riyadhkeys.example', 'SA', 'Riyadh Keys Real Estate', 'ops@riyadhkeys.example', '55 555 3390', 8, 210, 'Pricing page', 'contacted', 'sn', '2026-09-28T12:35'],
  ['Hannah', 'Price', 'hannah@thamesside.example', 'GB', 'Thamesside Estates', 'broker@thamesside.example', '20 5555 0192', 7, 184, 'Referral', 'contacted', 'mm', '2026-09-26T09:15'],
  ['Zachary', 'Zimmerman', 'zach@mackenziehall.example', 'US', 'MacKenzie Hall Realty', 'broker@mackenziehall.example', '(555) 812-6634', 11, 307, 'Enterprise plan form', 'quote', 'oa', '2026-09-10T14:00'],
  ['Nour', 'Saleh', 'nour@marinavista.example', 'AE', 'Marina Vista Brokers', 'office@marinavista.example', '52 555 4410', 5, 158, 'Sales call', 'quote', 'mm', '2026-09-12T10:30'],
  ['Ethan', 'Brooks', 'ethan@lakeshoregroup.example', 'CA', 'Lakeshore Group', 'broker@lakeshoregroup.example', '(647) 555-0198', 14, 402, 'Pricing page', 'quote', 'sn', '2026-09-08T09:00'],
  ['Hussein', 'Mohamed', 'hussein@deltahomes.example', 'EG', 'Delta Homes', 'broker@deltahomes.example', '111 555 6640', 3, 40, 'Referral', 'won', 'mm', '2026-08-21T11:10'],
  ['Grace', 'Holland', 'grace@summitcrest.example', 'US', 'Summit Crest Realty', 'broker@summitcrest.example', '(555) 670-2211', 16, 512, 'Enterprise plan form', 'won', 'oa', '2026-08-14T15:45'],
  ['Khalid', 'Otaibi', 'khalid@jeddahbay.example', 'SA', 'Jeddah Bay Realty', 'office@jeddahbay.example', '56 555 8823', 6, 175, 'Sales call', 'won', 'sn', '2026-08-30T13:20'],
  ['McKenzie', 'Perry', 'mckenzie@kylealexander.example', 'US', 'Kyle Alexander Properties', 'broker@kylealexander.example', '(555) 238-9902', 5, 146, 'Enterprise plan form', 'lost', 'oa', '2026-08-03T10:05'],
  ['Amira', 'Fouad', 'amira@alexcoast.example', 'EG', 'Alex Coast Realty', 'broker@alexcoast.example', '128 555 1203', 2, 20, 'Pricing page', 'lost', 'mm', '2026-08-24T09:40'],
  ['Oliver', 'Grant', 'oliver@kensingtonrow.example', 'GB', 'Kensington Row', 'office@kensingtonrow.example', '20 5555 7741', 9, 233, 'Referral', 'lost', 'sn', '2026-07-28T16:30'],
  // Customers with more than one opportunity: a second branch for Riyadh Keys, an upsell for a won customer
  ['Faisal', 'Al Harbi', 'faisal@riyadhkeys.example', 'SA', 'Riyadh Keys Real Estate', 'ops@riyadhkeys.example', '55 555 3390', 3, 60, 'Referral', 'new', 'sn', '2026-10-05T10:15'],
  ['Khalid', 'Otaibi', 'khalid@jeddahbay.example', 'SA', 'Jeddah Bay Realty', 'office@jeddahbay.example', '56 555 8823', 2, 40, 'Sales call', 'contacted', 'sn', '2026-09-30T09:00']
]

const LOST = { 'Kyle Alexander Properties': 'Chose a competitor', 'Alex Coast Realty': 'Not a fit (too small)', 'Kensington Row': 'Price too high' }
// Scheduled next activities relative to TODAY: [days from today, type, summary]
const TODOS = {
  'Cairo Heights Brokerage': [-3, 'call', 'Call back about the MLS feed per office'],
  'Shana Bryant Homes': [0, 'meeting', 'Product demo with the office managers'],
  'Riyadh Keys Real Estate': [2, 'call', 'Confirm seat count and SSO requirement'],
  'Thamesside Estates': [-1, 'email', 'Send the data migration checklist'],
  'MacKenzie Hall Realty': [-6, 'email', 'Follow up on the quotation'],
  'Marina Vista Brokers': [0, 'call', 'Walk through the quotation with Nour'],
  'Lakeshore Group': [4, 'meeting', 'Pricing review with the broker of record'],
  'Kamal Pena Group': [1, 'call', 'First call: check whether they need SSO']
}
const addMin = (iso, m) => { const d = new Date(Date.parse(iso + ':00Z') + m * 60000); return d.toISOString().slice(0, 16) }
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
const STAGE_ORDER = ['new', 'contacted', 'quote', 'won']

export function seedEnterprise() {
  const leads = [], activities = [], audit = [], todos = [], quotes = [], files = []
  let aid = 1, qn = 101
  const act = (leadId, type, text, by, at, extra = {}) => activities.push({ id: 'a' + aid++, leadId, type, text, by, at, ...extra })
  const log = (leadId, action, by, at, from = null, to = null, detail = '') => audit.push({ id: 'u' + aid++, leadId, action, by, at, from, to, detail })
  const seen = new Set() // seed todos and files once per customer
  RAW.forEach((r, i) => {
    const [first, last, email, country, brokerage, brokerEmail, phone, offices, agents, source, stage, op, submitted] = r
    const id = 'ENT-' + (1040 + i)
    const products = [...defaultLines(agents), ...(stage !== 'new' && i % 2 === 0 ? [{ id: 'IDX Pro', qty: 1, interval: 'monthly' }] : [])]
    const lead = { id, first, last, email, country, brokerage, brokerEmail, phone, offices, agents, source, stage, operator: op, submitted, lostReason: LOST[brokerage] || null, priority: agents > 400 ? 3 : agents > 200 ? 2 : agents > 100 ? 1 : 0, products, seats: seatsOf(products), stageSince: submitted }
    leads.push(lead)
    act(id, 'created', `${brokerage} requested the Enterprise plan (${agents} agents, ${offices} offices)`, 'System', submitted)
    log(id, 'Request submitted', 'System', submitted, null, null, `Source: ${source}`)
    let t = addMin(submitted, 95)
    const opName = op ? operatorById(op).name : null
    if (op) {
      log(id, 'Owner assigned', ACTOR, t, 'Unassigned', opName)
      act(id, 'assign', `Assigned to ${opName}`, ACTOR, t)
      t = addMin(t, 60)
    }
    const path = stage === 'lost' ? ['new', 'contacted'] : STAGE_ORDER.slice(0, STAGE_ORDER.indexOf(stage) + 1)
    if (path.includes('contacted')) {
      act(id, 'call', `Intro call with ${first} ${last}: ${agents} agents across ${offices} offices, wants MLS feeds per office`, opName, t)
      t = addMin(t, 30)
      log(id, 'Stage changed', opName, t, 'New', 'Contacted'); act(id, 'stage', 'Moved New → Contacted', opName, t); lead.stageSince = t
      t = addMin(t, 60 * 26)
      act(id, 'email', `Sent the Enterprise overview and security pack to ${brokerEmail}`, opName, t)
    }
    if (path.includes('quote')) {
      t = addMin(t, 60 * 30)
      act(id, 'meeting', 'Demo with the broker and office managers; agreed on seat count and onboarding plan', opName, t)
      t = addMin(t, 60 * 20)
      const q = { id: `Q-2026-${String(qn++).padStart(4, '0')}`, leadId: id, lines: [...defaultLines(agents, i % 2 ? 'annual' : 'monthly'), { id: 'IDX Pro', qty: 1, interval: i % 2 ? 'annual' : 'monthly' }, ...(offices > 10 ? [{ id: 'Extra Microsite', qty: 2, interval: 'monthly' }] : [])].map(x => (agents > 300 && x.id !== 'Extra Microsite' ? { ...x, disc: 10, discType: 'pct' } : x)), seats: agents, validUntil: addDays(t.slice(0, 10), 30), note: '', status: stage === 'won' ? 'accepted' : 'sent', createdAt: addMin(t, -40), sentAt: t, by: opName }
      quotes.push(q)
      const f = { id: 'f' + aid++, leadId: id, name: `${q.id}.pdf`, size: 21800 + agents * 7, kind: 'quote', quoteId: q.id, by: opName, at: t }
      files.push(f)
      act(id, 'quote', `Quotation ${q.id} marked as sent`, opName, t, { quoteId: q.id, files: [f.id] })
      log(id, 'Quotation sent', opName, t, null, null, `${q.id} · ${agents} seats · ${billingLabel(q.lines)}`)
      log(id, 'Stage changed', opName, t, 'Contacted', 'Quotation sent', q.id); act(id, 'stage', `Moved Contacted → Quotation sent · ${q.id}`, opName, t); lead.stageSince = t
    }
    if (stage === 'won') {
      t = addMin(t, 60 * 48)
      const q = quotes[quotes.length - 1]
      log(id, 'Stage changed', opName, t, 'Quotation sent', 'Won', `${q.id} accepted`); act(id, 'stage', `Moved Quotation sent → Won · ${q.id} accepted`, opName, t); lead.stageSince = t
    }
    if (stage === 'lost') {
      t = addMin(t, 60 * 72)
      log(id, 'Stage changed', opName, t, 'Contacted', 'Lost', `Reason: ${lead.lostReason}`); act(id, 'stage', `Moved Contacted → Lost · ${lead.lostReason}`, opName, t); lead.stageSince = t
    }
    if (stage === 'new' && op) { act(id, 'note', 'Large brokerage; check whether they need SSO before the first call', opName, addMin(t, 10)) }
    const first1 = !seen.has(brokerage); seen.add(brokerage)
    if (first1 && brokerage === 'Riyadh Keys Real Estate') files.push({ id: 'f' + aid++, leadId: id, name: 'Security questionnaire - Riyadh Keys.pdf', size: 184320, kind: 'upload', by: opName, at: addMin(t, 30) })
    const td = TODOS[brokerage]
    if (td && first1) todos.push({ id: 't' + aid++, leadId: id, due: addDays(TODAY, td[0]), type: td[1], summary: td[2], assignee: op, createdAt: addMin(t, 5), by: opName })
  })
  const clamp = x => (x.at > NOW ? { ...x, at: NOW } : x)
  leads.forEach(l => { if (l.stageSince > NOW) l.stageSince = NOW })
  // Expected close: when the operator expects the deal to be decided. Won = the day it closed; lost = none.
  const CLOSE_IN = { new: 45, contacted: 35, quote: 21 }
  leads.forEach((l, i) => { l.expectedClose = l.stage === 'won' ? l.stageSince.slice(0, 10) : l.stage === 'lost' ? null : addDays(l.submitted.slice(0, 10), CLOSE_IN[l.stage] + (i % 4) * 7) })
  return { leads, activities: activities.map(clamp), audit: audit.map(clamp), todos, quotes, files: files.map(clamp) }
}

// "3d ago" style relative time from NOW
export function ago(iso) {
  const m = Math.max(0, Math.round((Date.parse(NOW + ':00Z') - Date.parse(iso + ':00Z')) / 60000))
  if (m < 60) return `${m || 1}m ago`
  const h = Math.round(m / 60); if (h < 24) return `${h}h ago`
  const d = Math.round(h / 24); if (d < 30) return `${d}d ago`
  return `${Math.round(d / 30)}mo ago`
}
// Whole days between a date and TODAY (negative = in the past)
export const daysFromToday = day => Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(TODAY + 'T00:00:00Z')) / 86400000)
export const daysSince = iso => Math.max(0, Math.floor((Date.parse(NOW + ':00Z') - Date.parse(iso + ':00Z')) / 86400000))
// Due state of a scheduled activity, as in a CRM activity bar
export const dueState = (day, time) => { const d = daysFromToday(day); return d < 0 || (d === 0 && time && time < NOW.slice(11, 16)) ? 'overdue' : d === 0 ? 'today' : 'planned' }
// Expected close on cards and lists: "Close Oct 30"; open deals past the date are overdue.
export const closeState = l => (!l.expectedClose || !OPEN_STAGES.includes(l.stage) ? '' : l.expectedClose < TODAY ? 'overdue' : l.expectedClose <= addDays(TODAY, 7) ? 'soon' : '')
export const closeLabel = l => { if (!l.expectedClose) return '—'; const d = new Date(l.expectedClose + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); return l.stage === 'won' ? `Closed ${d}` : `Close ${d}` }
export const dueLabel = (day, time) => (time ? `${dueDay(day)} · ${time}` : dueDay(day))
const dueDay = day => { const d = daysFromToday(day); return d < -1 ? `${-d} days overdue` : d === -1 ? 'Yesterday' : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `In ${d} days` }
export const fileSize = b => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB')
export const isEmail = s => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s.trim())
