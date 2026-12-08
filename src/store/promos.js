import { defineStore } from 'pinia'
import { NOW, PLANS, ADDONS, planById, addonById } from '../data/catalog'
import { usd, fmtDateTime } from '../utils/format'
import { INVOICES, storyWs } from '../data/financials'
import { SUBSCRIPTIONS } from '../data/subscriptions'

const ACTOR = 'mina magdy'

// Catalogue items a promo of this target type can be scoped to (prices in cents).
export const scopeItems = target =>
  (target === 'ADD_ON' ? ADDONS : PLANS).map(i => ({ id: i.id, price: i.price * 100, annual: i.annualPrice ? i.annualPrice * 100 : null }))

export const itemPrice = id => ((planById(id) || addonById(id) || { price: 0 }).price) * 100

export const TARGET_LABEL = { PLAN: 'Plan', ADD_ON: 'Add-on', RENEWAL: 'Renewal' }
// What the discount is calculated on, per target type.
export const APPLIES_TO = {
  PLAN: 'Base plan line only',
  ADD_ON: 'Selected add-on line only',
  RENEWAL: 'Total renewal invoice: plan + add-ons + extra seats'
}
// Which plan billing intervals a Plan or Renewal promo applies to. Add-on promos have no interval.
export const INTERVAL_LABEL = { MONTHLY: 'Monthly only', ANNUAL: 'Annual only', BOTH: 'Monthly and annual' }
export const MODE_LABEL = { PERCENTAGE: 'Percentage', FIXED_AMOUNT: 'Fixed amount', FULL_DISCOUNT: 'Full discount' }

// Status is derived from draft flag, provider sync, manual deactivation and the validity window.
export const statusOf = (p, now = NOW) => {
  if (p.draft) return 'Draft'
  if (p.sync === 'Failed' || p.sync === 'Pending') return p.sync === 'Failed' ? 'Sync failed' : 'Syncing'
  if (p.manual) return 'Inactive'
  if (now < p.start) return 'Scheduled'
  if (now > p.end) return 'Expired'
  if (p.cap && (p.reds || []).length >= p.cap) return 'Limit reached'
  return 'Active'
}

// Discount on an eligible subtotal, in cents. Never exceeds the subtotal.
export const discountOf = (p, cents) => {
  if (p.mode === 'FULL_DISCOUNT') return cents
  if (p.mode === 'PERCENTAGE') return Math.min(cents, Math.max(0, Math.round(cents * (Number(p.value) || 0) / 100)))
  return Math.min(cents, Math.max(0, Math.round((Number(p.value) || 0) * 100)))
}

// The total cap blocks new redemptions once reached. Uses left, or null when there is no cap.
export const usesLeft = p => (p.cap ? Math.max(0, p.cap - (p.reds || []).length) : null)
// A full-discount code on a monthly plan's first invoice works like a trial: the first month is free,
// the renewal after it is a normal paid invoice, and the workspace is counted as paying from then on.
export const isFreeFirstMonth = p => p.mode === 'FULL_DISCOUNT' && p.target === 'PLAN'
export const FREE_FIRST_MONTH_TIP = 'Works like a trial. Workspaces that used this code got their first subscription invoice free. When that month ends, the renewal is charged at the normal price and they are no longer on a trial.'

export const discountLabel = p => {
  if (p.mode === 'FULL_DISCOUNT') return '100% off'
  if (!(Number(p.value) > 0)) return '—'
  return p.mode === 'PERCENTAGE' ? `${Number(p.value)}% off` : `${usd(Math.round(p.value * 100))} off`
}

export const totalsOf = p => {
  const original = p.reds.reduce((s, r) => s + r.orig, 0)
  const discount = p.reds.reduce((s, r) => s + (r.discount ?? discountOf(p, r.orig)), 0)
  return { uses: p.reds.length, original, discount, final: original - discount }
}

// Redemptions come from the invoices in Financials that carry this code, so invoice numbers and amounts match.
// Void invoices never count as a use.
const wsName = id => SUBSCRIPTIONS.find(s => s.id === id)?.name || id
// When the total cap was reached: the date of the redemption that used the last allowed use
const capAt = (code, cap) => (INVOICES.filter(i => i.discount?.code === code && i.status !== 'Void').map(i => i.issued).sort()[cap - 1] || '2026-09-20') + 'T09:00'
const redsOf = code => INVOICES.filter(i => i.discount?.code === code && i.status !== 'Void').map(i => {
  const line = i.lines.find(l => l.desc === i.discount.line) || i.lines[0]
  const addon = i.type === 'Add-on'
  return {
    ws: i.workspace, wsId: i.wsId, plan: i.plan, admin: i.admin, adminEmail: i.email, inv: i.id,
    item: addon ? line.desc.replace(' · prorated', '') : i.plan, orig: line.amount, discount: i.discount.amount,
    at: `${i.issued}T09:00`, kind: addon ? 'Add-on purchase' : 'Plan purchase'
  }
}).sort((a, b) => (a.at < b.at ? 1 : -1))
const log = (at, what, who = ACTOR) => ({ at, who, what })

const seed = () => [
  {
    id: 'promo-autumn26', code: 'AUTUMN26', name: 'Autumn 2026 Campaign', label: 'Autumn Special – 20% Off',
    desc: 'Seasonal promotion for new workspaces. 20% off the first invoice.',
    target: 'PLAN', mode: 'PERCENTAGE', value: 20, currency: 'USD', scope: ['Growth', 'Brokerage'], interval: 'BOTH', cap: null,
    start: '2026-09-01T00:00', end: '2026-11-30T23:59', tz: 'UTC', manual: null, sync: 'Synced', draft: false,
    stripe: { coupon: 'co_autumn26', promotion: 'promo_autumn26' }, createdBy: ACTOR, createdAt: '2026-08-25T10:12',
    reds: redsOf('AUTUMN26'),
    failed: [
      { ws: storyWs('past-due').name, wsId: storyWs('past-due').id, reason: 'Payment failed — promo not consumed', at: '2026-09-30T13:02' },
      { ws: wsName('WS-20011'), wsId: 'WS-20011', reason: 'Checkout abandoned — reservation released', at: '2026-09-17T19:44' }
    ],
    audit: [log('2026-08-25T10:12', 'Promo code created'), log('2026-08-25T10:12', 'Stripe coupon and promotion code synced', 'System')]
  },
  {
    id: 'promo-idxlaunch', code: 'IDXLAUNCH', name: 'IDX Core launch offer', label: '$50 off IDX Core',
    desc: 'Launch incentive for the first IDX Core invoice.',
    target: 'ADD_ON', mode: 'FIXED_AMOUNT', value: 50, currency: 'USD', scope: ['IDX Core'], interval: null, cap: 2,
    start: '2026-08-01T00:00', end: '2026-10-31T23:59', tz: 'UTC', manual: null, sync: 'Synced', draft: false,
    stripe: { coupon: 'co_idxlaunch', promotion: 'promo_idxlaunch' }, createdBy: ACTOR, createdAt: '2026-07-24T09:30',
    reds: redsOf('IDXLAUNCH'),
    failed: [],
    audit: [log('2026-07-24T09:30', 'Promo code created'), log('2026-07-24T09:30', 'Stripe coupon and promotion code synced', 'System'), log(capAt('IDXLAUNCH', 2), 'Total cap of 2 reached — new redemptions blocked', 'System')]
  },
  {
    id: 'promo-renew15', code: 'RENEW15', name: 'Winter renewal retention', label: '15% off your next renewal',
    desc: 'Retention offer applied at the next renewal charge.',
    target: 'RENEWAL', mode: 'PERCENTAGE', value: 15, currency: 'USD', scope: ['Starter', 'Growth'], interval: 'BOTH', cap: null,
    start: '2026-11-01T00:00', end: '2027-01-31T23:59', tz: 'UTC', manual: null, sync: 'Synced', draft: false,
    stripe: { coupon: 'co_renew15', promotion: 'promo_renew15' }, createdBy: ACTOR, createdAt: '2026-09-29T17:02',
    reds: [], failed: [],
    audit: [log('2026-09-29T17:02', 'Promo code created (scheduled)'), log('2026-09-29T17:02', 'Stripe coupon and promotion code synced', 'System')]
  },
  {
    id: 'promo-welcome100', code: 'WELCOME100', name: 'Starter launch — first month free', label: 'First month free',
    desc: 'Full discount on the first Starter invoice. Works like a trial: the renewal after it is paid.',
    target: 'PLAN', mode: 'FULL_DISCOUNT', value: 0, currency: 'USD', scope: ['Starter'], interval: 'MONTHLY', cap: null,
    start: '2026-08-01T00:00', end: '2026-10-31T23:59', tz: 'UTC', manual: null, sync: 'Synced', draft: false,
    stripe: { coupon: 'co_welcome100', promotion: 'promo_welcome100' }, createdBy: ACTOR, createdAt: '2026-07-27T11:45',
    reds: redsOf('WELCOME100'),
    failed: [],
    audit: [log('2026-07-27T11:45', 'Promo code created'), log('2026-07-27T11:45', 'Stripe coupon and promotion code synced', 'System')]
  },
  {
    id: 'promo-broker10', code: 'BROKER10', name: 'Brokerage partner referral', label: '10% off Brokerage',
    desc: 'Partner referral offer.',
    target: 'PLAN', mode: 'PERCENTAGE', value: 10, currency: 'USD', scope: ['Brokerage'], interval: 'BOTH', cap: null,
    start: '2026-07-01T00:00', end: '2026-12-31T23:59', tz: 'UTC', manual: { at: '2026-09-12T15:30', by: ACTOR, reason: 'Campaign ended early' }, sync: 'Synced', draft: false,
    stripe: { coupon: 'co_broker10', promotion: 'promo_broker10' }, createdBy: ACTOR, createdAt: '2026-06-28T08:20',
    reds: redsOf('BROKER10'),
    failed: [],
    audit: [log('2026-06-28T08:20', 'Promo code created'), log('2026-09-12T15:30', 'Deactivated — Campaign ended early')]
  },
  {
    id: 'promo-seats20', code: 'SEATS20', name: 'Extra seats expansion push', label: '$20 off extra seats',
    desc: 'Expansion incentive for growing teams.',
    target: 'ADD_ON', mode: 'FIXED_AMOUNT', value: 20, currency: 'USD', scope: ['Extra Seat'], interval: null, cap: null,
    start: '2026-10-01T00:00', end: '2026-12-31T23:59', tz: 'UTC', manual: null, sync: 'Failed', draft: false,
    stripe: null, createdBy: ACTOR, createdAt: '2026-10-03T16:05',
    reds: [], failed: [],
    audit: [log('2026-10-03T16:05', 'Promo code created'), log('2026-10-03T16:05', 'Stripe sync failed — provider temporarily unavailable', 'System')]
  }
]

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

export const usePromoStore = defineStore('promos', {
  state: () => ({ promos: seed(), flash: null }),
  getters: {
    byId: state => id => state.promos.find(p => p.id === id),
    syncFailures: state => state.promos.filter(p => statusOf(p) === 'Sync failed')
  },
  actions: {
    isCodeTaken(code, exceptId) {
      const norm = String(code).trim().toUpperCase()
      return this.promos.some(p => p.code.toUpperCase() === norm && p.id !== exceptId)
    },
    setFlash(tone, text) { this.flash = { tone, text } },
    clearFlash() { this.flash = null },

    fromForm(form, extra) {
      return {
        id: form.id || 'promo-' + form.code.toLowerCase() + '-' + Date.now().toString(36),
        code: form.code, name: form.name, label: form.label, desc: form.desc,
        target: form.target, mode: form.mode, value: form.mode === 'FULL_DISCOUNT' ? 0 : Number(form.value) || 0,
        currency: form.currency, scope: [...form.scope], interval: form.target === 'ADD_ON' ? null : form.interval, cap: form.capMode === 'cap' ? Number(form.cap) : null,
        start: `${form.startDate}T${form.startTime}`, end: `${form.endDate}T${form.endTime}`, tz: form.tz,
        manual: null, reds: [], failed: [], createdBy: ACTOR, createdAt: NOW,
        ...extra
      }
    },
    upsert(promo) {
      this.promos = [promo, ...this.promos.filter(p => p.id !== promo.id)]
    },

    saveDraft(form) {
      const promo = this.fromForm(form, { draft: true, sync: 'Disabled', stripe: null, form: { ...form, scope: [...form.scope] }, audit: [log(NOW, 'Draft saved')] })
      promo.form.id = promo.id
      this.upsert(promo)
      this.setFlash('ok', `Draft ${promo.code} saved. It is not redeemable until it is created and synced with Stripe.`)
      return promo
    },

    // Creates the ListaCRM record, then syncs the Stripe coupon/promotion (idempotent on promo id in the real API).
    async create(form) {
      await wait(1200)
      const ref = form.code.toLowerCase()
      const promo = this.fromForm(form, {
        draft: false, sync: 'Synced', stripe: { coupon: 'co_' + ref, promotion: 'promo_' + ref },
        audit: [log(NOW, 'Promo code created'), log(NOW, 'Stripe coupon and promotion code synced', 'System')]
      })
      this.upsert(promo)
      this.setFlash('ok', statusOf(promo) === 'Scheduled'
        ? `Promo code ${promo.code} is scheduled to become active on ${fmtDateTime(promo.start)}.`
        : `Promo code ${promo.code} was created successfully.`)
      return promo
    },

    deactivate(id, reason) {
      const p = this.byId(id)
      if (!p) return
      p.manual = { at: NOW, by: ACTOR, reason }
      p.audit.push(log(NOW, `Deactivated — ${reason}`))
      this.setFlash('ok', `Promo code ${p.code} is now inactive. New redemptions are blocked.`)
    },
    reactivate(id) {
      const p = this.byId(id)
      if (!p) return
      p.manual = null
      p.audit.push(log(NOW, 'Reactivated within validity window'))
      this.setFlash('ok', `Promo code ${p.code} is active again.`)
    },
    async retrySync(id) {
      const p = this.byId(id)
      if (!p) return
      p.sync = 'Pending'
      p.audit.push(log(NOW, 'Stripe sync retried'))
      await wait(1200)
      const ref = p.code.toLowerCase()
      p.sync = 'Synced'
      p.stripe = { coupon: 'co_' + ref, promotion: 'promo_' + ref }
      p.audit.push(log(NOW, 'Stripe coupon and promotion code synced', 'System'))
      this.setFlash('ok', `Stripe sync completed. Promo code ${p.code} is now ${statusOf(p).toLowerCase()}.`)
    }
  }
})
