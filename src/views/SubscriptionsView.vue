<script setup>
// Subscriptions (R1, read-only): plan mix, add-on attach, seat utilization, the subscription book and lifecycle activity.
// Built from the Figma page "Subscriptions" (screens 01–04). No plan, cancel or renew actions in R1.
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore } from '../store'
import { money, fmtDate, fmtDateTime } from '../utils/format'
import InfoTip from '../components/InfoTip.vue'
import { PLANS, ADDONS, planById } from '../data/catalog'
import {
  SUBSCRIPTIONS, SUB_EVENTS, SUB_STATUSES, SEAT_LEVELS, EVENT_TYPES, PAID, AT_RISK,
  subTone, subHelp, seatLevel, subNote, renewText, ago, entitlements, subHistory, daysFrom
} from '../data/subscriptions'

const store = useAppStore()
const route = useRoute()
const router = useRouter()
const planColor = id => planById(id)?.color || '#94a3b8'
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`

/* ---------- Page filters ---------- */
const cycle = ref('all')
const scoped = computed(() => SUBSCRIPTIONS.filter(s =>
  (store.filters.plan === 'all' || s.plan === store.filters.plan) && (cycle.value === 'all' || s.interval === cycle.value)))
const resetPage = () => { store.filters.plan = 'all'; cycle.value = 'all'; clearFilters(); clearEventFilters() }
const paid = computed(() => scoped.value.filter(s => PAID.includes(s.status)))
// New = started paying in the last 30 days (ListaCRM has no free trial)
const fresh = computed(() => paid.value.filter(s => daysFrom(s.since) >= -30))
const MRR = computed(() => paid.value.reduce((x, s) => x + s.mrr, 0))

/* ---------- KPIs ---------- */
const kpis = computed(() => {
  const p = paid.value, risk = p.filter(s => AT_RISK.includes(s.status))
  const ending = p.filter(s => s.status === 'Cancelling'), down = p.filter(s => s.scheduled)
  const seatsPaid = p.reduce((x, s) => x + s.seats.paid, 0), seatsUsed = p.reduce((x, s) => x + s.seats.used, 0)
  return [
    { id: 'paid', label: 'Paid subscriptions', value: p.length.toLocaleString(), sub: `${p.length - risk.length} in good standing · ${risk.length} payment issues`,
      help: 'Workspaces on a paid plan: Active, Past due, Grace period and Cancelling (still billed until the period ends). Cancelled workspaces are not counted.' },
    { id: 'new', label: 'New in 30 days', value: fresh.value.length.toLocaleString(), sub: `${money(fresh.value.reduce((x, s) => x + s.mrr, 0))} new MRR`,
      help: 'Workspaces that started a paid plan in the last 30 days. ListaCRM has no free trial, so every new workspace pays from day one and is already in MRR.' },
    { id: 'risk', label: 'Revenue at risk', value: money(risk.reduce((x, s) => x + s.mrr, 0)), sub: `${risk.filter(s => s.status === 'Past due').length} past due · ${risk.filter(s => s.status === 'Grace period').length} in grace period`, tone: 'bad',
      help: 'MRR of subscriptions whose last payment failed (Past due) or whose retries are exhausted (Grace period). It is lost if the payment is not recovered.' },
    { id: 'ending', label: 'Scheduled to end', value: money(ending.reduce((x, s) => x + s.mrr, 0) + down.reduce((x, s) => x - s.scheduled.delta, 0)), sub: `${plural(ending.length, 'cancellation')} · ${down.filter(s => s.scheduled.kind === 'downgrade').length} downgrades · ${down.filter(s => s.scheduled.kind === 'seats').length} seat cuts`, tone: 'warn',
      help: 'MRR that will stop at the period end: scheduled cancellations, plus the MRR difference of scheduled downgrades and seat reductions. Customers keep access until then.' },
    { id: 'seats', label: 'Seat utilization', value: pct(seatsUsed, seatsPaid) + '%', sub: `${seatsUsed.toLocaleString()} of ${seatsPaid.toLocaleString()} paid seats in use`,
      help: 'Seats with an active member ÷ paid seats (included + extra), across paid subscriptions. Pending invitations are not counted as used.' }
  ]
})

/* ---------- Tabs ---------- */
const TABS = [['plans', 'Plans & add-ons'], ['list', 'Subscriptions'], ['activity', 'Activity']]
const tab = ref(TABS.some(t => t[0] === route.query.tab) ? route.query.tab : 'plans')
watch(tab, t => router.replace({ query: { ...route.query, tab: t } }))
const onTabKey = (e, i) => {
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!d) return
  const next = TABS[(i + d + TABS.length) % TABS.length][0]
  tab.value = next
  nextTick(() => document.getElementById(`sub-tab-${next}`)?.focus())
}

/* ---------- Plans & add-ons ---------- */
const planRows = computed(() => PLANS.map(p => {
  const pp = paid.value.filter(s => s.plan === p.id), M = pp.reduce((x, s) => x + s.mrr, 0)
  return { ...p, paid: pp.length, fresh: fresh.value.filter(s => s.plan === p.id).length, mrr: M, arpu: pp.length ? Math.round(M / pp.length) : 0, share: pct(M, MRR.value) }
}))
const planTotal = computed(() => ({ paid: paid.value.length, fresh: fresh.value.length, mrr: MRR.value, arpu: paid.value.length ? Math.round(MRR.value / paid.value.length) : 0 }))
const donut = computed(() => {
  const T = planRows.value.reduce((x, r) => x + r.paid, 0) || 1
  let acc = 0
  return `conic-gradient(${planRows.value.map(r => { const a = acc; acc += (r.paid / T) * 100; return `${r.color} ${a}% ${acc}%` }).join(', ')})`
})
const addonRows = computed(() => {
  const p = paid.value
  const rows = ADDONS.filter(a => a.id !== 'Extra Seat').map(a => {
    const has = p.filter(s => s.addons.some(x => x.id === a.id))
    const note = a.id === 'IDX Core' || a.id === 'IDX Pro'
      ? `${a.id === 'IDX Pro' ? 'Advanced search and lead capture' : 'Listings feed on the microsite'} · $${a.price}/mo`
      : `${has.filter(s => s.addons.some(x => x.unassigned)).length} not assigned to an agent · $${a.price}/mo`
    return { id: a.id, n: has.length, base: p.length, rate: pct(has.length, p.length), mrr: has.length * a.price, note }
  })
  const elig = p.filter(s => s.plan !== 'Starter'), seats = elig.filter(s => s.extra)
  const extra = seats.reduce((x, s) => x + s.extra, 0)
  rows.splice(2, 0, { id: 'Extra Seat', n: seats.length, base: elig.length, rate: pct(seats.length, elig.length), mrr: extra * 35, note: `${extra} extra seats · $35/seat/mo · Growth and up` })
  return rows
})
const addonMrr = computed(() => addonRows.value.reduce((x, a) => x + a.mrr, 0))
const seatRows = computed(() => PLANS.map(p => {
  const pp = paid.value.filter(s => s.plan === p.id), P = pp.reduce((x, s) => x + s.seats.paid, 0), U = pp.reduce((x, s) => x + s.seats.used, 0)
  return { id: p.id, color: p.color, used: U, paid: P, pct: pct(U, P), level: !P ? 'ok' : U >= P ? 'cap' : U / P < 0.5 ? 'under' : 'ok' }
}).filter(r => r.paid))
const seatSignals = computed(() => ({
  under: paid.value.filter(s => seatLevel(s.seats) === 'under').length,
  cap: paid.value.filter(s => s.plan !== 'Starter' && seatLevel(s.seats) === 'cap').length,
  invites: paid.value.reduce((x, s) => x + s.pendingInvites, 0)
}))

/* ---------- Subscriptions list ---------- */
const q = ref(route.query.q || '')
const status = ref('all')
const renews = ref('all')
const seatUse = ref('all')
const showMore = ref(false)
const interval = ref('all')
const addon = ref('all')
const RENEWS = [['overdue', 'Overdue'], ['d7', 'Next 7 days'], ['d30', 'Next 30 days'], ['d90', 'Next 90 days']]
const inRenew = (s, r) => {
  if (r === 'all') return true
  if (s.status === 'Cancelled' || !s.renews) return false
  const d = daysFrom(s.status === 'Cancelling' ? s.endsAt : s.renews)
  return r === 'overdue' ? d < 0 : d >= 0 && d <= { d7: 7, d30: 30, d90: 90 }[r]
}
const statusCounts = computed(() => Object.fromEntries(SUB_STATUSES.map(s => [s.id, scoped.value.filter(x => x.status === s.id).length])))
const filtered = computed(() => {
  const t = q.value.trim().toLowerCase()
  return scoped.value.filter(s =>
    (!t || [s.name, s.id, s.owner, s.email].some(v => v.toLowerCase().includes(t))) &&
    (status.value === 'all' || s.status === status.value) &&
    inRenew(s, renews.value) &&
    (seatUse.value === 'all' || seatLevel(s.seats) === seatUse.value) &&
    (interval.value === 'all' || s.interval === interval.value) &&
    (addon.value === 'all' || (addon.value === 'none' ? !s.addons.length && !s.extra : addon.value === 'Extra Seat' ? s.extra > 0 : s.addons.some(a => a.id === addon.value))))
})
const moreCount = computed(() => [interval.value, addon.value].filter(v => v !== 'all').length)
const hasFilters = computed(() => !!q.value || [status.value, renews.value, seatUse.value, interval.value, addon.value].some(v => v !== 'all'))
const clearFilters = () => { q.value = ''; status.value = renews.value = seatUse.value = interval.value = addon.value = 'all' }
const page = ref(1)
const pageSize = ref(10)
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
watch([filtered, pageSize], () => { page.value = 1 })
const STATUS_TIP = SUB_STATUSES.map(s => `${s.id} · ${s.help}`).join('\n')
const SEAT_TIP = SEAT_LEVELS.map(s => `${s.label} · ${s.help}`).join('\n')
const seatLabel = s => SEAT_LEVELS.find(l => l.id === seatLevel(s.seats))?.label || ''

/* ---------- Activity ---------- */
const scopedIds = computed(() => new Set(scoped.value.map(s => s.id)))
const events = computed(() => SUB_EVENTS.filter(e => scopedIds.value.has(e.ws)))
const evType = ref('all')
const evResult = ref('all')
const evFollow = ref('all')
const evMore = ref(false)
const evActor = ref('all')
const evQ = ref('')
const RESULTS = computed(() => [...new Set(events.value.map(e => e.result))].sort())
const evFiltered = computed(() => {
  const t = evQ.value.trim().toLowerCase()
  return events.value.filter(e =>
    (!t || e.workspace.toLowerCase().includes(t) || e.details.toLowerCase().includes(t)) &&
    (evType.value === 'all' || e.type === evType.value) &&
    (evResult.value === 'all' || e.result === evResult.value) &&
    (evFollow.value === 'all' || (evFollow.value === 'yes') === e.follow) &&
    (evActor.value === 'all' || (evActor.value === 'system' ? ['System', 'Stripe'].includes(e.actor) : !['System', 'Stripe'].includes(e.actor))))
})
const followCount = computed(() => events.value.filter(e => e.follow).length)
const evHasFilters = computed(() => !!evQ.value || [evType.value, evResult.value, evFollow.value, evActor.value].some(v => v !== 'all'))
const clearEventFilters = () => { evQ.value = ''; evType.value = evResult.value = evFollow.value = evActor.value = 'all' }
const evPage = ref(1)
const evPages = computed(() => Math.max(1, Math.ceil(evFiltered.value.length / 10)))
const evPaged = computed(() => evFiltered.value.slice((evPage.value - 1) * 10, evPage.value * 10))
watch(evFiltered, () => { evPage.value = 1 })
const FOLLOW_TIP = 'Follow up marks events that need a check before money or access is lost: failed payments, grace periods, scheduled cancellations, downgrades and seat cuts, and unassigned add-ons. Contact the workspace outside the Backoffice.'

const upcoming = computed(() => {
  const within = (s, iso) => { const d = daysFrom(iso); return d >= 0 && d <= 30 }
  const ren = paid.value.filter(s => s.status !== 'Cancelling' && !s.scheduled && within(s, s.renews))
  // First renewal of a workspace that started recently: the first charge after the first payment
  const first = ren.filter(s => s.interval === 'Monthly' && daysFrom(s.since) >= -45)
  const down = paid.value.filter(s => s.scheduled?.kind === 'downgrade' && within(s, s.scheduled.at))
  const seats = paid.value.filter(s => s.scheduled?.kind === 'seats' && within(s, s.scheduled.at))
  const canc = paid.value.filter(s => s.status === 'Cancelling' && within(s, s.endsAt))
  const items = [
    ...canc.map(s => ({ s, at: s.endsAt, sev: 'bad', title: `${s.name} · cancellation`, detail: `${s.plan} ends · −${money(s.mrr)} MRR · ${s.reason}` })),
    ...down.map(s => ({ s, at: s.scheduled.at, sev: 'warn', title: `${s.name} · downgrade`, detail: `${s.plan} → ${s.scheduled.to} · −${money(-s.scheduled.delta)} MRR` })),
    ...seats.map(s => ({ s, at: s.scheduled.at, sev: 'warn', title: `${s.name} · seat reduction`, detail: `${s.scheduled.from} → ${s.scheduled.to} seats · −${money(-s.scheduled.delta)} MRR` }))
  ].sort((a, b) => (a.at < b.at ? -1 : 1))
  return {
    readouts: [
      ['Renewals', ren.length, money(ren.reduce((x, s) => x + s.mrr, 0)) + ' MRR'],
      ['First renewals', first.length, money(first.reduce((x, s) => x + s.mrr, 0)) + ' MRR'],
      ['Downgrades', down.length, '−' + money(down.reduce((x, s) => x - s.scheduled.delta, 0))],
      ['Seat reductions', seats.length, '−' + money(seats.reduce((x, s) => x - s.scheduled.delta, 0))],
      ['Cancellations', canc.length, '−' + money(canc.reduce((x, s) => x + s.mrr, 0))]
    ],
    items
  }
})
const showAllUpcoming = ref(false)

/* ---------- Drawer ---------- */
const active = ref(null)
const closeBtn = ref(null)
let lastFocus = null
const openSub = s => { lastFocus = document.activeElement; active.value = s; nextTick(() => closeBtn.value?.focus()) }
const openWs = id => { const s = SUBSCRIPTIONS.find(x => x.id === id); if (s) openSub(s) }
const closeSub = () => { active.value = null; nextTick(() => lastFocus?.focus?.()) }
const onKey = e => { if (e.key === 'Escape' && active.value) closeSub() }
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
const banner = s => {
  if (s.status === 'Past due') return `Payment failed. Retry ${s.attempt + 1} of 4 runs on ${fmtDate(s.nextRetry)}. Follow up with the owner to update the card.`
  if (s.status === 'Grace period') return `All retries failed. The workspace is suspended on ${fmtDate(s.endsAt)} unless payment is recovered.`
  if (s.status === 'Cancelling') return `Cancellation scheduled for ${fmtDate(s.endsAt)} (${s.reason}). Follow up before the period ends.`
  if (s.scheduled?.kind === 'downgrade') return `Downgrade to ${s.scheduled.to} scheduled for ${fmtDate(s.scheduled.at)}.`
  if (s.scheduled?.kind === 'seats') return `Seats drop from ${s.scheduled.from} to ${s.scheduled.to} on ${fmtDate(s.scheduled.at)}.`
  return ''
}
const listPrice = s => { const p = planById(s.plan); return s.interval === 'Annual' ? `${money(p.annualPrice)}/yr` : `${money(p.price)}/mo` }
</script>

<template>
  <div class="bo-page">
    <!-- Header -->
    <div class="bo-between" style="align-items: flex-end">
      <div style="flex: 1 1 300px">
        <h1 class="bo-h1">Subscriptions</h1>
        <div class="bo-sub">Plans, add-ons, seats and lifecycle across every workspace · <strong style="color: var(--bo-text)">as of {{ fmtDate('2026-10-07') }}</strong></div>
      </div>
      <div class="bo-rowflex" style="align-items: flex-end">
        <div style="width: 150px">
          <label class="bo-flabel" for="sub-plan">Plan</label>
          <select id="sub-plan" v-model="store.filters.plan" class="bo-in">
            <option value="all">All plans</option>
            <option v-for="p in PLANS" :key="p.id" :value="p.id">{{ p.id }}</option>
          </select>
        </div>
        <div style="width: 160px">
          <label class="bo-flabel" for="sub-cycle">Billing cycle</label>
          <select id="sub-cycle" v-model="cycle" class="bo-in">
            <option value="all">All cycles</option>
            <option value="Monthly">Monthly</option>
            <option value="Annual">Annual</option>
          </select>
        </div>
        <button class="bo-btn" @click="resetPage">Reset</button>
      </div>
    </div>

    <!-- KPIs -->
    <section class="bo-grid-5" aria-label="Subscription KPIs">
      <div v-for="k in kpis" :key="k.id" class="bo-card bo-kpi">
        <div class="bo-kpi-head">
          <div class="bo-kpi-label">{{ k.label }}</div>
          <InfoTip :text="k.help" :label="`How ${k.label} is calculated`" align="right" />
        </div>
        <div class="bo-kpi-value" :style="k.tone === 'bad' ? { color: 'var(--bo-bad)' } : null">{{ k.value }}</div>
        <div class="bo-hint">{{ k.sub }}</div>
      </div>
    </section>

    <!-- Tabs -->
    <div class="bo-tabs" role="tablist" aria-label="Subscriptions sections">
      <button
        v-for="([id, label], i) in TABS" :id="`sub-tab-${id}`" :key="id" class="bo-tab" :class="{ on: tab === id }" role="tab"
        :aria-selected="tab === id" :aria-controls="`sub-panel-${id}`" :tabindex="tab === id ? 0 : -1"
        @click="tab = id" @keydown="onTabKey($event, i)"
      >
        {{ label }}<span v-if="id === 'list'" class="n">{{ scoped.length }}</span><span v-if="id === 'activity'" class="n">{{ followCount }}</span>
      </button>
    </div>

    <!-- ================= Plans & add-ons ================= -->
    <div v-if="tab === 'plans'" id="sub-panel-plans" role="tabpanel" aria-labelledby="sub-tab-plans" class="bo-stack" style="gap: 16px">
      <div class="bo-split">
        <section class="bo-card bo-pad bo-stack bo-col-main">
          <div>
            <h2 class="bo-h2 bo-thtip">Plan tiers <InfoTip text="Paid subscriptions, new subscriptions and MRR per plan. MRR includes add-ons and extra seats; annual plans are divided by 12. ARPU = MRR ÷ paid subscriptions." label="About plan tiers" /></h2>
            <div class="bo-hint">List price, subscriptions and revenue by plan · new = started in the last 30 days</div>
          </div>
          <div style="overflow-x: auto">
            <table class="bo-table compact">
              <thead><tr><th>Plan</th><th class="bo-num">List price</th><th class="bo-num">Seats incl.</th><th class="bo-num">Paid</th><th class="bo-num">New (30d)</th><th class="bo-num">MRR</th><th class="bo-num">ARPU</th><th class="bo-num">Share</th></tr></thead>
              <tbody>
                <tr v-for="r in planRows" :key="r.id">
                  <td class="nowrap" style="font-weight: 600"><i class="bo-dot" :style="{ background: r.color }"></i>{{ r.id }}</td>
                  <td class="bo-num nowrap">{{ money(r.price) }}/mo<div class="bo-sub2">{{ money(r.annualPrice) }}/yr</div></td>
                  <td class="bo-num">{{ r.freeSeats }}</td>
                  <td class="bo-num">{{ r.paid }}</td>
                  <td class="bo-num">{{ r.fresh }}</td>
                  <td class="bo-num nowrap">{{ money(r.mrr) }}</td>
                  <td class="bo-num nowrap">{{ money(r.arpu) }}</td>
                  <td class="bo-num">{{ r.share }}%</td>
                </tr>
              </tbody>
              <tfoot>
                <tr><td>Total</td><td></td><td></td><td class="bo-num">{{ planTotal.paid }}</td><td class="bo-num">{{ planTotal.fresh }}</td><td class="bo-num nowrap">{{ money(planTotal.mrr) }}</td><td class="bo-num nowrap">{{ money(planTotal.arpu) }}</td><td class="bo-num">100%</td></tr>
              </tfoot>
            </table>
          </div>
        </section>

        <section class="bo-card bo-pad bo-stack bo-col-side">
          <div>
            <h2 class="bo-h2 bo-thtip">Plan mix <InfoTip text="Share of paid subscriptions on each plan. Cancelled workspaces are excluded." label="About plan mix" align="right" /></h2>
            <div class="bo-hint">Paid subscriptions by plan</div>
          </div>
          <div style="display: flex; justify-content: center">
            <div class="bo-donut" :style="{ background: donut }" role="img" :aria-label="`Plan mix of ${planTotal.paid} paid subscriptions`">
              <div class="bo-donut-hole">
                <div style="font-size: 17px; font-weight: 700; line-height: 1.2">{{ planTotal.paid }}</div>
                <div class="bo-hint">paid</div>
              </div>
            </div>
          </div>
          <div class="bo-legend" style="justify-content: center; flex-wrap: wrap">
            <span v-for="r in planRows" :key="r.id"><i class="bo-sw" :style="{ background: r.color }"></i>{{ r.id }} {{ pct(r.paid, planTotal.paid) }}%</span>
          </div>
        </section>
      </div>

      <div class="bo-grid-2">
        <section class="bo-card bo-pad bo-stack">
          <div class="bo-between">
            <div>
              <h2 class="bo-h2 bo-thtip">Add-on attach <InfoTip text="Share of paid subscriptions with each add-on. Extra Seat is measured against Growth, Brokerage and Enterprise only, because Starter cannot buy seats." label="About add-on attach" /></h2>
              <div class="bo-hint">{{ money(addonMrr) }} add-on MRR</div>
            </div>
          </div>
          <div v-for="a in addonRows" :key="a.id" class="bo-stack" style="gap: 6px">
            <div class="bo-between"><strong>{{ a.id }}</strong><div class="bo-num"><strong>{{ a.rate }}%</strong> <span class="bo-hint">· {{ a.n }} of {{ a.base }} · {{ money(a.mrr) }}</span></div></div>
            <div class="bo-bar" role="img" :aria-label="`${a.id}: ${a.rate}% attach`"><div :style="{ width: Math.max(a.rate, 1) + '%' }"></div></div>
            <div class="bo-hint">{{ a.note }}</div>
          </div>
        </section>

        <section class="bo-card bo-pad bo-stack">
          <div>
            <h2 class="bo-h2 bo-thtip">Seat utilization <InfoTip :text="`Seats in use ÷ paid seats, per plan.\n${SEAT_TIP}`" label="About seat utilization" align="right" /></h2>
            <div class="bo-hint">Seats in use ÷ paid seats</div>
          </div>
          <div v-for="r in seatRows" :key="r.id" class="bo-stack" style="gap: 6px">
            <div class="bo-between"><strong><i class="bo-dot" :style="{ background: r.color }"></i>{{ r.id }}</strong><span class="bo-num"><strong>{{ r.pct }}%</strong> <span class="bo-hint">· {{ r.used }} / {{ r.paid }}</span></span></div>
            <div class="bo-seatbar" :class="r.level" role="img" :aria-label="`${r.id}: ${r.used} of ${r.paid} seats in use`"><div :style="{ width: Math.min(r.pct, 100) + '%' }"></div></div>
          </div>
          <div class="bo-readout">
            <div><span class="bo-hint bo-thtip">Underused <InfoTip :text="SEAT_LEVELS[0].help" label="About underused workspaces" /></span><strong>{{ seatSignals.under }} workspaces</strong></div>
            <div><span class="bo-hint bo-thtip">At cap <InfoTip :text="`${SEAT_LEVELS[2].help} Growth and up only: Starter has one seat and cannot add more.`" label="About workspaces at cap" align="right" /></span><strong>{{ seatSignals.cap }} workspaces</strong></div>
            <div><span class="bo-hint">Pending invites</span><strong>{{ seatSignals.invites }}</strong></div>
          </div>
        </section>
      </div>
    </div>

    <!-- ================= Subscriptions list ================= -->
    <section v-if="tab === 'list'" id="sub-panel-list" role="tabpanel" aria-labelledby="sub-tab-list" class="bo-card">
      <div class="bo-pad bo-stack" style="padding-bottom: 14px">
        <div>
          <h2 class="bo-h2">Subscriptions <span class="bo-hint" style="font-weight: 400">· {{ filtered.length }} of {{ scoped.length }}</span></h2>
          <div class="bo-hint">Select a row for seats, add-ons, entitlements and history</div>
        </div>
        <div class="bo-filters">
          <div class="bo-fsearch">
            <label class="bo-flabel" for="sub-q">Search</label>
            <input id="sub-q" v-model="q" class="bo-in" type="search" placeholder="Workspace, owner or email" />
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="sub-status">Status</label><InfoTip :text="STATUS_TIP" label="What each subscription status means" /></div>
            <select id="sub-status" v-model="status" class="bo-in">
              <option value="all">All statuses</option>
              <option v-for="s in SUB_STATUSES" :key="s.id" :value="s.id">{{ s.id }} ({{ statusCounts[s.id] }})</option>
            </select>
          </div>
          <div>
            <label class="bo-flabel" for="sub-renews">Renews</label>
            <select id="sub-renews" v-model="renews" class="bo-in">
              <option value="all">Any time</option>
              <option v-for="[k, l] in RENEWS" :key="k" :value="k">{{ l }}</option>
            </select>
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="sub-seat">Seat usage</label><InfoTip :text="SEAT_TIP" label="What each seat usage level means" /></div>
            <select id="sub-seat" v-model="seatUse" class="bo-in">
              <option value="all">All levels</option>
              <option v-for="l in SEAT_LEVELS" :key="l.id" :value="l.id">{{ l.label }}</option>
            </select>
          </div>
          <template v-if="showMore">
            <div>
              <label class="bo-flabel" for="sub-int">Billing cycle</label>
              <select id="sub-int" v-model="interval" class="bo-in">
                <option value="all">All cycles</option><option value="Monthly">Monthly</option><option value="Annual">Annual</option>
              </select>
            </div>
            <div>
              <label class="bo-flabel" for="sub-addon">Add-on</label>
              <select id="sub-addon" v-model="addon" class="bo-in">
                <option value="all">Any add-on</option><option value="none">No add-ons</option>
                <option v-for="a in ADDONS" :key="a.id" :value="a.id">{{ a.id }}</option>
              </select>
            </div>
          </template>
          <div class="bo-factions">
            <button class="bo-btn" :aria-expanded="showMore" @click="showMore = !showMore">{{ showMore ? 'Fewer filters' : 'More filters' }}<span v-if="!showMore && moreCount" class="bo-count">{{ moreCount }}</span></button>
            <button class="bo-btn" :disabled="!hasFilters" @click="clearFilters">Clear filters</button>
          </div>
        </div>
      </div>

      <div class="bo-tablewrap">
        <table class="bo-table roomy dense">
          <thead>
            <tr>
              <th>Workspace</th>
              <th>Plan</th>
              <th><span class="bo-thtip">Status <InfoTip :text="STATUS_TIP" label="What each subscription status means" /></span></th>
              <th class="bo-num"><span class="bo-thtip">MRR <InfoTip text="Monthly recurring revenue from this subscription: plan, extra seats and add-ons. Annual plans are divided by 12. Cancelled subscriptions show $0." label="About MRR" /></span></th>
              <th><span class="bo-thtip">Seats <InfoTip :text="`Members using a seat ÷ paid seats (included + extra).\n${SEAT_TIP}`" label="About the seats column" /></span></th>
              <th>Add-ons</th>
              <th><span class="bo-thtip">Renews <InfoTip text="Next renewal date. For Cancelling, the date access ends; for Past due and Grace period, the renewal that failed." label="About the renews column" /></span></th>
              <th><span class="bo-thtip">Last active <InfoTip text="Last time any member of the workspace used ListaCRM." label="About last active" align="right" /></span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in paged" :key="s.id" class="click" tabindex="0" :aria-label="`Open ${s.name}`" @click="openSub(s)" @keydown.enter="openSub(s)">
              <td style="min-width: 180px">
                <div style="font-weight: 600">{{ s.name }}</div>
                <div class="bo-sub2">{{ s.email }}</div>
              </td>
              <td class="nowrap">
                <div style="font-weight: 600"><i class="bo-dot" :style="{ background: planColor(s.plan) }"></i>{{ s.plan }}</div>
                <div class="bo-sub2">{{ s.interval }}</div>
              </td>
              <td class="nowrap">
                <span class="bo-pill" :class="subTone(s.status)" :title="subHelp(s.status)">{{ s.status }}</span>
                <div class="bo-sub2">{{ subNote(s) }}</div>
              </td>
              <td class="bo-num nowrap" style="font-weight: 700">{{ money(s.mrr) }}</td>
              <td style="min-width: 120px">
                <template v-if="s.status !== 'Cancelled'">
                  <div class="bo-between" style="font-size: 12.5px"><span><strong>{{ s.seats.used }}</strong> / {{ s.seats.paid }}</span><span class="bo-hint">{{ seatLabel(s) }}</span></div>
                  <div class="bo-seatbar sm" :class="seatLevel(s.seats)"><div :style="{ width: pct(s.seats.used, s.seats.paid) + '%' }"></div></div>
                </template>
                <span v-else class="bo-hint">—</span>
              </td>
              <td style="min-width: 110px">
                <div v-if="s.addons.length || s.extra" style="display: flex; flex-direction: column; align-items: flex-start; gap: 3px">
                  <span v-for="a in s.addons" :key="a.id" class="bo-tag sm" :class="{ warn: a.unassigned }" :title="a.unassigned ? 'Not assigned to an agent' : ''">{{ a.id }}</span>
                  <span v-if="s.extra" class="bo-tag sm">+{{ s.extra }} seats</span>
                </div>
                <span v-else class="bo-hint">None</span>
              </td>
              <td class="nowrap">
                <div :class="{ 'bo-due-late': renewText(s).sub.includes('overdue') }">{{ renewText(s).date }}</div>
                <div class="bo-sub2">{{ renewText(s).sub }}</div>
              </td>
              <td class="nowrap bo-hint">{{ ago(s.lastActive) }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="!paged.length" class="bo-empty">
          <div style="font-weight: 600; color: var(--bo-text)">No subscriptions match these filters.</div>
          <div style="margin: 4px 0 12px">Try another status, renewal window or seat level.</div>
          <button class="bo-btn" @click="clearFilters">Clear filters</button>
        </div>
      </div>

      <div v-if="filtered.length" class="bo-pager">
        <div class="bo-rowflex" style="gap: 8px">
          <span class="bo-hint">Rows per page</span>
          <select v-model.number="pageSize" class="bo-in" aria-label="Rows per page" style="width: 76px; min-height: 32px; padding: 4px 8px">
            <option :value="10">10</option><option :value="25">25</option><option :value="50">50</option>
          </select>
          <span class="bo-hint">{{ (page - 1) * pageSize + 1 }}–{{ Math.min(page * pageSize, filtered.length) }} of {{ filtered.length }}</span>
        </div>
        <nav class="pages" aria-label="Subscription pages">
          <button class="pg" :disabled="page === 1" aria-label="Previous page" @click="page--">‹</button>
          <template v-for="n in pages" :key="n">
            <button v-if="n === 1 || n === pages || Math.abs(n - page) <= 1" class="pg" :class="{ on: page === n }" :aria-current="page === n ? 'page' : undefined" @click="page = n">{{ n }}</button>
            <span v-else-if="n === 2 || n === pages - 1" class="bo-hint">…</span>
          </template>
          <button class="pg" :disabled="page === pages" aria-label="Next page" @click="page++">›</button>
        </nav>
      </div>
    </section>

    <!-- ================= Activity ================= -->
    <div v-if="tab === 'activity'" id="sub-panel-activity" role="tabpanel" aria-labelledby="sub-tab-activity" class="bo-stack" style="gap: 16px">
      <section class="bo-card bo-pad bo-stack">
        <div class="bo-between">
          <div>
            <h2 class="bo-h2 bo-thtip">Coming up · next 30 days <InfoTip text="Scheduled lifecycle changes in the next 30 days. The list shows what needs a follow-up: cancellations, downgrades and seat cuts. First renewals are counted because a new workspace is most likely to leave at its first renewal." label="About coming up" /></h2>
            <div class="bo-hint">Renewals and scheduled changes that affect MRR</div>
          </div>
          <button v-if="upcoming.items.length > 6" class="bo-btn sm" @click="showAllUpcoming = !showAllUpcoming">{{ showAllUpcoming ? 'Show fewer' : `View all ${upcoming.items.length}` }}</button>
        </div>
        <div class="bo-readout">
          <div v-for="[l, n, sub] in upcoming.readouts" :key="l"><span class="bo-hint">{{ l }}</span><strong>{{ n }}</strong><span class="bo-hint">{{ sub }}</span></div>
        </div>
        <div>
          <div v-for="it in (showAllUpcoming ? upcoming.items : upcoming.items.slice(0, 6))" :key="it.title + it.at" class="bo-item click" role="button" tabindex="0" @click="openSub(it.s)" @keydown.enter="openSub(it.s)">
            <span class="bo-tl-dot" :class="it.sev" style="flex: none"></span>
            <div style="flex: 1; min-width: 0">
              <div style="font-weight: 600">{{ it.title }}</div>
              <div class="bo-hint">{{ it.detail }}</div>
            </div>
            <div class="bo-hint nowrap" style="flex: none">{{ fmtDate(it.at) }} · in {{ plural(daysFrom(it.at), 'day') }}</div>
          </div>
          <div v-if="!upcoming.items.length" class="bo-empty">Nothing scheduled in the next 30 days.</div>
        </div>
      </section>

      <section class="bo-card">
        <div class="bo-pad bo-stack" style="padding-bottom: 14px">
          <div>
            <h2 class="bo-h2 bo-thtip">Subscription events <span class="bo-hint" style="font-weight: 400">· {{ evFiltered.length }} of {{ events.length }}</span> <InfoTip text="Audit log category “Subscription, Billing & Add-ons”: plan changes, renewals, invoice status, grace periods, cancellations, seat purchases and reductions, add-on purchases, status changes and assignments." label="About subscription events" /></h2>
            <div class="bo-hint">{{ followCount }} need a follow-up</div>
          </div>
          <div class="bo-filters">
            <div class="bo-fsearch">
              <label class="bo-flabel" for="ev-q">Search</label>
              <input id="ev-q" v-model="evQ" class="bo-in" type="search" placeholder="Workspace or details" />
            </div>
            <div>
              <label class="bo-flabel" for="ev-type">Event</label>
              <select id="ev-type" v-model="evType" class="bo-in">
                <option value="all">All events</option>
                <option v-for="t in EVENT_TYPES" :key="t" :value="t">{{ t }}</option>
              </select>
            </div>
            <div>
              <label class="bo-flabel" for="ev-result">Status</label>
              <select id="ev-result" v-model="evResult" class="bo-in">
                <option value="all">All statuses</option>
                <option v-for="r in RESULTS" :key="r" :value="r">{{ r }}</option>
              </select>
            </div>
            <div>
              <div class="bo-flabel bo-thtip"><label for="ev-follow">Follow-up</label><InfoTip :text="FOLLOW_TIP" label="About follow-up" /></div>
              <select id="ev-follow" v-model="evFollow" class="bo-in">
                <option value="all">All events</option><option value="yes">Needs follow-up ({{ followCount }})</option><option value="no">No follow-up</option>
              </select>
            </div>
            <template v-if="evMore">
              <div>
                <label class="bo-flabel" for="ev-actor">Actor</label>
                <select id="ev-actor" v-model="evActor" class="bo-in">
                  <option value="all">Anyone</option><option value="customer">Workspace members</option><option value="system">System and Stripe</option>
                </select>
              </div>
            </template>
            <div class="bo-factions">
              <button class="bo-btn" :aria-expanded="evMore" @click="evMore = !evMore">{{ evMore ? 'Fewer filters' : 'More filters' }}<span v-if="!evMore && evActor !== 'all'" class="bo-count">1</span></button>
              <button class="bo-btn" :disabled="!evHasFilters" @click="clearEventFilters">Clear filters</button>
            </div>
          </div>
        </div>
        <div class="bo-tablewrap">
          <table class="bo-table roomy dense">
            <thead><tr><th>Date &amp; time</th><th>Workspace</th><th>Event</th><th>Status</th><th>Details</th><th>Actor</th><th><span class="bo-thtip">Follow-up <InfoTip :text="FOLLOW_TIP" label="About follow-up" align="right" /></span></th></tr></thead>
            <tbody>
              <tr v-for="e in evPaged" :key="e.id" class="click" tabindex="0" @click="openWs(e.ws)" @keydown.enter="openWs(e.ws)">
                <td class="nowrap">{{ fmtDateTime(e.at) }}</td>
                <td style="min-width: 160px"><div style="font-weight: 600">{{ e.workspace }}</div><div class="bo-sub2"><i class="bo-dot" :style="{ background: planColor(e.plan) }"></i>{{ e.plan }}</div></td>
                <td class="nowrap">{{ e.type }}</td>
                <td class="nowrap"><span class="bo-pill" :class="e.tone">{{ e.result }}</span></td>
                <td style="min-width: 220px">{{ e.details }}</td>
                <td class="nowrap"><div>{{ e.actor }}</div><div class="bo-sub2">{{ e.role }}</div></td>
                <td><span v-if="e.follow" class="bo-tag sm warn">Follow up</span><span v-else class="bo-hint">—</span></td>
              </tr>
            </tbody>
          </table>
          <div v-if="!evPaged.length" class="bo-empty">
            <div style="font-weight: 600; color: var(--bo-text)">No events match these filters.</div>
            <button class="bo-btn" style="margin-top: 10px" @click="clearEventFilters">Clear filters</button>
          </div>
        </div>
        <div v-if="evFiltered.length" class="bo-pager">
          <span class="bo-hint">{{ (evPage - 1) * 10 + 1 }}–{{ Math.min(evPage * 10, evFiltered.length) }} of {{ evFiltered.length }}</span>
          <nav class="pages" aria-label="Event pages">
            <button class="pg" :disabled="evPage === 1" aria-label="Previous page" @click="evPage--">‹</button>
            <span class="bo-hint">Page {{ evPage }} of {{ evPages }}</span>
            <button class="pg" :disabled="evPage === evPages" aria-label="Next page" @click="evPage++">›</button>
          </nav>
        </div>
      </section>
    </div>

    <!-- ================= Subscription drawer ================= -->
    <template v-if="active">
      <div class="bo-scrim" @click="closeSub"></div>
      <aside class="bo-drawer" role="dialog" aria-modal="true" :aria-label="`Subscription for ${active.name}`">
        <div class="bo-drawer-head">
          <div class="bo-between" style="align-items: center">
            <div class="bo-rowflex" style="gap: 10px">
              <h2 class="bo-h2" style="margin: 0">{{ active.name }}</h2>
              <span class="bo-pill" :class="subTone(active.status)">{{ active.status }}</span>
            </div>
            <button ref="closeBtn" class="bo-iconbtn" aria-label="Close subscription" @click="closeSub">
              <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
          <div>
            <div class="bo-kpi-value">{{ money(active.mrr) }} <span class="bo-hint" style="font-size: 13px; font-weight: 400">/mo MRR</span></div>
            <div class="bo-hint">{{ active.id }} · {{ active.owner }} · {{ active.email }}</div>
          </div>
          <div class="bo-hint">{{ subHelp(active.status) }}</div>
        </div>
        <div class="bo-drawer-body">
          <div v-if="banner(active)" class="bo-banner warn" role="status">{{ banner(active) }}</div>

          <section class="bo-card bo-pad">
            <h2 class="bo-h2" style="font-size: 15px; margin-bottom: 6px">Subscription</h2>
            <div class="bo-kv"><span>Plan</span><span><i class="bo-dot" :style="{ background: planColor(active.plan) }"></i>{{ active.plan }} · {{ active.interval }} <span class="bo-hint" style="font-weight: 400">· list {{ listPrice(active) }}</span></span></div>
            <div class="bo-kv"><span>{{ active.status === 'Cancelling' ? 'Access ends' : active.status === 'Cancelled' ? 'Ended' : 'Renews' }}</span><span>{{ active.status === 'Cancelled' ? fmtDate(active.endsAt) : fmtDate(active.status === 'Cancelling' ? active.endsAt : active.renews) }} <span class="bo-hint" style="font-weight: 400">{{ renewText(active).sub }}</span></span></div>
            <div class="bo-kv"><span>Customer since</span><span>{{ fmtDate(active.since) }}</span></div>
            <div class="bo-kv"><span>Payment method</span><span>{{ active.pm }}</span></div>
            <div class="bo-kv"><span>Last active</span><span>{{ ago(active.lastActive) }}</span></div>
            <div class="bo-kv"><span>Workspace</span><span><RouterLink class="bo-link" style="font-size: 14px" :to="{ name: 'customers-workspace', params: { id: active.id } }">Open workspace</RouterLink></span></div>
          </section>

          <section v-if="active.status !== 'Cancelled'" class="bo-card bo-pad bo-stack" style="gap: 8px">
            <h2 class="bo-h2 bo-thtip" style="font-size: 15px">Seats <InfoTip :text="SEAT_TIP" label="About seat usage" /></h2>
            <div class="bo-between" style="font-size: 13px"><span><strong>{{ active.seats.used }}</strong> of {{ active.seats.paid }} seats in use</span><span class="bo-hint">{{ seatLabel(active) }}</span></div>
            <div class="bo-seatbar" :class="seatLevel(active.seats)"><div :style="{ width: pct(active.seats.used, active.seats.paid) + '%' }"></div></div>
            <div class="bo-kv"><span>Included in plan</span><span>{{ active.seats.included }}</span></div>
            <div class="bo-kv"><span>Extra seats</span><span>{{ active.extra ? `${active.extra} · ${money(active.extra * 35)}/mo` : 'None' }}</span></div>
            <div class="bo-kv"><span>Pending invitations</span><span>{{ active.pendingInvites || 'None' }}</span></div>
          </section>

          <section class="bo-card bo-pad">
            <h2 class="bo-h2 bo-thtip" style="font-size: 15px; margin-bottom: 6px">Add-ons and entitlements <InfoTip text="What this workspace can use today, resolved from its plan and active add-ons." label="About entitlements" /></h2>
            <div class="bo-kv"><span>Add-ons</span><span>
              <span v-if="!active.addons.length" class="bo-hint">None</span>
              <span v-else class="bo-rowflex" style="gap: 4px"><span v-for="a in active.addons" :key="a.id" class="bo-tag" :class="{ warn: a.unassigned }">{{ a.id }} · ${{ a.price }}/mo{{ a.unassigned ? ' · not assigned' : '' }}</span></span>
            </span></div>
            <div v-for="[k, v] in entitlements(active)" :key="k" class="bo-kv"><span>{{ k }}</span><span>{{ v }}</span></div>
          </section>

          <section class="bo-card bo-pad">
            <h2 class="bo-h2" style="font-size: 15px; margin-bottom: 6px">Subscription history</h2>
            <div class="bo-tl">
              <div v-for="(e, n) in subHistory(active)" :key="n" class="bo-tl-item">
                <span class="bo-tl-dot" :class="e.tone"></span>
                <span>{{ e.text }}</span>
                <span class="bo-hint nowrap">{{ fmtDate(e.at) }}</span>
              </div>
            </div>
          </section>
        </div>
      </aside>
    </template>
  </div>
</template>
