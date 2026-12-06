<script setup>
// Users & Engagement: how people use ListaCRM across every workspace. Analytics only, like the live Backoffice page
// (backofficedev.listacrm.com/en/users): KPIs, Engagement and Acquisition funnel. No user list and no actions here:
// members, invitations, change email, reset password and deactivate live in Customers → workspace → Members.
// Numbers come from the same member lists as the workspace page, so the two pages always agree.
import { computed, ref, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore } from '../store'
import { useCustomersStore } from '../store/customers'
import { money, fmtDate } from '../utils/format'
import InfoTip from '../components/InfoTip.vue'
import { PLANS, planById } from '../data/catalog'
import { addDays, daysFrom } from '../data/subscriptions'
import { TYPES, ONBOARDING_STEPS } from '../data/customers'
import { activity, trend, adoption, joinedWithin, DAY, TODAY } from '../data/users'
import { usageOf, milestones, MILESTONES, FEATURES, CATEGORIES } from '../data/usage'

const app = useAppStore()
const cs = useCustomersStore()
cs.seedAll() // members are seeded once here, never inside a computed
const route = useRoute()
const router = useRouter()
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
const n = x => x.toLocaleString('en-US')
const shortDate = iso => fmtDate(iso).replace(/, \d{4}$/, '')
const planColor = id => planById(id)?.color || '#94a3b8'

/* ---------- Scope (page filters, kept in the URL so a view can be shared) ---------- */
const q0 = route.query
const type = ref(TYPES.some(t => t.id === q0.type) ? q0.type : 'all')
const wsStatus = ref(typeof q0.status === 'string' ? q0.status : 'all')
const inPlanType = w => (app.filters.plan === 'all' || w.plan === app.filters.plan) && (type.value === 'all' || w.type === type.value)
const wsAll = computed(() => cs.list.filter(inPlanType)) // cancelled included: signups and churn need them
const wsOpen = computed(() => wsAll.value.filter(w => w.access !== 'Cancelled'))
// Workspace status options come from the data, with counts, so an empty option is never offered blindly
const STATUS_TIP = 'Active: paid and working. Grace period: the last payment failed and ListaCRM is retrying. Cancelling: ends at the end of the paid period. Suspended: nobody can sign in.'
const statusOpts = computed(() => {
  const by = {}
  for (const w of wsOpen.value) by[w.access] = (by[w.access] || 0) + 1
  return ['Active', 'Grace period', 'Cancelling', 'Suspended'].filter(x => by[x] != null || wsStatus.value === x).map(x => ({ id: x, count: by[x] || 0 }))
})
const wsScoped = computed(() => wsOpen.value.filter(w => wsStatus.value === 'all' || w.access === wsStatus.value))
const wsIds = computed(() => new Set(wsScoped.value.map(w => w.id)))
const people = computed(() => cs.users.filter(u => wsIds.value.has(u.ws) && (u.status === 'Active' || u.status === 'Deactivated')))
const active = computed(() => people.value.filter(u => u.status === 'Active'))
const pageFiltered = computed(() => app.filters.plan !== 'all' || type.value !== 'all' || wsStatus.value !== 'all')
const resetPage = () => { app.filters.plan = 'all'; type.value = 'all'; wsStatus.value = 'all' }

/* ---------- KPIs (same four as the live page) ---------- */
const act = computed(() => activity(active.value))
const weeks = computed(() => trend(act.value))
const prev = computed(() => weeks.value[weeks.value.length - 2])
const change = (now, before) => {
  if (!before) return { text: 'No change', tone: '' }
  const d = ((now - before) / before) * 100
  return Math.abs(d) < 0.05 ? { text: '— no change vs last week', tone: '' } : { text: `${d > 0 ? '↑' : '↓'} ${Math.abs(d).toFixed(1)}% vs last week`, tone: d > 0 ? 'up' : 'down' }
}
const onboarded = computed(() => wsScoped.value.filter(w => w.onboarding.step >= ONBOARDING_STEPS.length).length)
const kpis = computed(() => {
  const a = act.value, p = prev.value, u = active.value
  const joined = u.filter(x => joinedWithin(x, 30)).length
  const live = wsScoped.value.filter(w => w.lastActive < 30 * DAY).length
  const newWs = wsScoped.value.filter(w => -daysFrom(w.since) <= 30).length
  return [
    { id: 'workspaces', label: 'Workspaces', value: n(wsScoped.value.length), delta: { text: `↑ ${n(newWs)} signed up in 30 days`, tone: newWs ? 'up' : '' }, sub: `${n(live)} active in the last 30 days`,
      help: 'Workspaces that are not cancelled (Active, Grace period, Cancelling and Suspended). Active: someone signed in and did something in the last 30 days.' },
    { id: 'users', label: 'Total users', value: n(u.length), delta: { text: `↑ ${n(joined)} joined in 30 days`, tone: joined ? 'up' : '' }, sub: `Across ${n(new Set(u.map(x => x.ws)).size)} workspaces`,
      help: 'Active users in workspaces that are not cancelled, owners included. Deactivated users and pending invitations are not counted.' },
    { id: 'activation', label: 'Activation rate', value: `${pct(onboarded.value, wsScoped.value.length)}%`, delta: { text: `${n(onboarded.value)} of ${n(wsScoped.value.length)} workspaces`, tone: '' }, sub: 'Finished all 4 onboarding steps',
      help: `Workspaces that finished every onboarding step: ${ONBOARDING_STEPS.join(' → ')}. Stalled workspaces are listed in Customers.` },
    { id: 'dau', label: 'Daily active users', value: n(a.dau), delta: change(a.dau, p?.dau), sub: `${pct(a.dau, a.mau)}% of monthly active users`,
      help: 'Users who signed in and did something in the CRM in the last 24 hours. The % is stickiness: daily ÷ monthly active users.' },
    { id: 'mau', label: 'Monthly active users', value: n(a.mau), delta: change(a.mau, p?.mau), sub: `${n(a.wau)} active this week`,
      help: 'Users active in the last 30 days. Always includes everyone active this week. Compared with the same count one week ago.' }
  ]
})

/* ---------- Tabs ---------- */
const TABS = [['engagement', 'Engagement'], ['acquisition', 'Acquisition funnel']]
const tab = ref(TABS.some(t => t[0] === route.query.tab) ? route.query.tab : 'engagement')
watch(tab, t => router.replace({ query: { ...route.query, tab: t } }))
const onTabKey = (e, i) => {
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!d) return
  const next = TABS[(i + d + TABS.length) % TABS.length][0]
  tab.value = next
  nextTick(() => document.getElementById(`usr-tab-${next}`)?.focus())
}

/* ---------- Engagement ---------- */
const maxBar = computed(() => Math.max(...weeks.value.map(w => w.mau), 1))
// Daily signups: new workspaces per day over the last 30 days
const days30 = computed(() => Array.from({ length: 30 }, (_, i) => addDays(TODAY, i - 29)))
const signupsByDay = computed(() => days30.value.map(d => ({ d, signups: wsAll.value.filter(w => w.since === d).length, cancels: wsAll.value.filter(w => w.status === 'Cancelled' && w.endsAt === d).length })))
const signups30 = computed(() => signupsByDay.value.reduce((x, y) => x + y.signups, 0))
const cancels30 = computed(() => signupsByDay.value.reduce((x, y) => x + y.cancels, 0))
const maxDay = computed(() => Math.max(1, ...signupsByDay.value.map(x => Math.max(x.signups, x.cancels))))
// Role mix
const ROLE_COLORS = ['var(--bo-primary)', 'var(--bo-plan-brokerage)', 'var(--bo-plan-solo)', 'var(--bo-plan-enterprise)', 'var(--bo-line-strong)']
const roleMix = computed(() => {
  const by = {}
  for (const u of active.value) by[u.role] = (by[u.role] || 0) + 1
  return Object.entries(by).sort((a, b) => b[1] - a[1]).map(([role, count], i) => ({ role, count, pct: pct(count, active.value.length), color: ROLE_COLORS[i % ROLE_COLORS.length] }))
})
const donut = computed(() => {
  let at = 0
  const parts = roleMix.value.map(r => { const from = at; at += (r.count / Math.max(1, active.value.length)) * 100; return `${r.color} ${from}% ${at}%` })
  return `conic-gradient(${parts.join(', ') || 'var(--bo-line) 0 100%'})`
})
// Retention cohort: users who joined in each of the last 8 weeks, and how many were active in the last 7 days
const cohorts = computed(() => Array.from({ length: 8 }, (_, i) => {
  const from = 7 * (i + 1), to = 7 * i
  const list = people.value.filter(u => u.joined && -daysFrom(u.joined) < from && -daysFrom(u.joined) >= to)
  const still = list.filter(u => u.status === 'Active' && u.lastActive != null && u.lastActive < 7 * DAY).length
  return { label: `Week of ${shortDate(addDays(TODAY, -from + 1))}`, weeks: i + 1, size: list.length, still, pct: pct(still, list.length) }
}))
// Heat cell levels (Figma "Heat cell"): 1 is the strongest
const cohortTone = p => `l${p >= 60 ? 1 : p >= 50 ? 2 : p >= 40 ? 3 : 4}`
// Module adoption and low adoption (link to Customers, the list lives there)
// BRD Usage Tracking: counters per workspace for the last 30 days, summed here (never one audit row per action)
const liveWs = computed(() => wsScoped.value.filter(w => w.lastActive < 30 * DAY))
const usageList = computed(() => liveWs.value.map(w => usageOf(w, cs.membersOf(w.id))))
const sumOf = get => { const v = usageList.value.map(get); return { total: v.reduce((a, b) => a + b, 0), ws: v.filter(x => x > 0).length } }
// Invitations sent in the last 30 days: accepted (joined), still pending, or expired
const invites30 = computed(() => {
  const m = [...wsIds.value].flatMap(ws => cs.membersOf(ws).map(x => ({ ...x, ws })))
  const accepted = m.filter(x => !x.owner && x.joined && -daysFrom(x.joined) <= 30).length
  const pending = m.filter(x => x.status === 'Invited' && x.invited && -daysFrom(x.invited) <= 30).length
  const expired = m.filter(x => x.status === 'Invite expired' && x.invited && -daysFrom(x.invited) <= 30).length
  const ws = new Set(m.filter(x => (x.invited && -daysFrom(x.invited) <= 30) || (!x.owner && x.joined && -daysFrom(x.joined) <= 30)).map(x => x.ws)).size
  return { total: accepted + pending + expired, accepted, pending, expired, ws }
})
const created = computed(() => {
  const t = (label, get, help) => ({ label, ...sumOf(get), help })
  const inv = invites30.value
  return [
    t('Leads', u => u.leads.created, 'New leads added in any workspace (Lead Created).'),
    t('External contacts', u => u.contacts.created, 'Lenders, title agents, inspectors and other partners added (External Contact Lifecycle).'),
    t('Deals', u => u.deals.created, 'New deals added to a pipeline (Deal Status Changed → Created).'),
    { label: 'Invitations sent', total: inv.total, ws: inv.ws, sub: `${n(inv.accepted)} accepted · ${n(inv.pending)} pending · ${n(inv.expired)} expired`, help: 'Invitations sent to join a workspace. Accepted: the person joined. Pending and expired invitations are managed in Customers → workspace → Invitations.' },
    t('Drip campaigns', u => u.drip.created, 'New drip campaigns created (Drip Campaign Status → Created).'),
    t('Social campaigns · Meta', u => u.social.campaigns, 'Social campaigns created for Facebook and Instagram (Social Campaign Status → Created).'),
    t('Social posts', u => u.social.posts, 'Organic posts published (Organic Post Status → Published).'),
    t('Google Ads campaigns', u => u.ads.google, 'Google Ads campaigns created from ListaCRM.')
  ]
})
const modules = computed(() => {
  const live = liveWs.value
  const us = usageList.value
  const rows = FEATURES.map(([name, get, category, help]) => {
    const vals = us.map(get)
    const using = vals.filter(v => v > 0).length
    return { name, category, help, total: vals.reduce((a, b) => a + b, 0), count: using, pct: pct(using, live.length) }
  })
  // Websites come from the workspace record, not usage counters
  const sites = adoption(wsScoped.value).filter(m => /microsite|idx/i.test(m.name)).map(m => ({ ...m, total: null, category: 'Microsite, Domain & SSL' }))
  return { live: live.length, list: [...rows, ...sites].sort((a, b) => b.pct - a.pct) }
})
// Feature usage table: search, category, adoption level and sort, all in the URL
const ADOPTION = [['high', 'High · 60% or more', p => p >= 60], ['medium', 'Medium · 30–59%', p => p >= 30 && p < 60], ['low', 'Low · under 30%', p => p < 30]]
const FSORTS = [['share', 'Share (high to low)'], ['total', 'Total (high to low)'], ['ws', 'Workspaces (high to low)'], ['avg', 'Per workspace (high to low)'], ['name', 'Feature (A to Z)']]
const fq = ref(typeof q0.fq === 'string' ? q0.fq : '')
const fcat = ref(CATEGORIES.includes(q0.fcat) ? q0.fcat : 'all')
const fadopt = ref(ADOPTION.some(a => a[0] === q0.fadopt) ? q0.fadopt : 'all')
const fsort = ref(FSORTS.some(x => x[0] === q0.fsort) ? q0.fsort : 'share')
const featRows = computed(() => modules.value.list.map(m => ({ ...m, avg: m.total != null && m.count ? m.total / m.count : null })))
const catCounts = computed(() => { const by = {}; for (const m of featRows.value) by[m.category] = (by[m.category] || 0) + 1; return by })
const usedCats = computed(() => CATEGORIES.filter(c => catCounts.value[c]).sort((a, b) => a.localeCompare(b)))
const adoptCount = id => featRows.value.filter(m => ADOPTION.find(a => a[0] === id)[2](m.pct) && (fcat.value === 'all' || m.category === fcat.value)).length
const featView = computed(() => {
  const t = fq.value.trim().toLowerCase()
  const test = ADOPTION.find(a => a[0] === fadopt.value)?.[2]
  const list = featRows.value.filter(m => (!t || `${m.name} ${m.category}`.toLowerCase().includes(t)) && (fcat.value === 'all' || m.category === fcat.value) && (!test || test(m.pct)))
  const by = { share: m => m.pct, total: m => m.total ?? -1, ws: m => m.count, avg: m => m.avg ?? -1 }
  return fsort.value === 'name' ? [...list].sort((a, b) => a.name.localeCompare(b.name)) : [...list].sort((a, b) => by[fsort.value](b) - by[fsort.value](a) || a.name.localeCompare(b.name))
})
const featFiltered = computed(() => !!fq.value.trim() || fcat.value !== 'all' || fadopt.value !== 'all')
const clearFeat = () => { fq.value = ''; fcat.value = 'all'; fadopt.value = 'all' }
const ariaSort = k => (fsort.value === k ? (k === 'name' ? 'ascending' : 'descending') : 'none')
const sortMark = k => (fsort.value === k ? (k === 'name' ? ' ↑' : ' ↓') : '')
const avgText = v => (v == null ? '—' : v >= 100 ? n(Math.round(v)) : v.toFixed(1))
watch([type, wsStatus, fq, fcat, fadopt, fsort], ([t, st, q, c, a, so]) => {
  const keep = { ...route.query, type: t === 'all' ? undefined : t, status: st === 'all' ? undefined : st, fq: q.trim() || undefined, fcat: c === 'all' ? undefined : c, fadopt: a === 'all' ? undefined : a, fsort: so === 'share' ? undefined : so }
  router.replace({ query: Object.fromEntries(Object.entries(keep).filter(([, v]) => v !== undefined)) })
})
const quiet = computed(() => wsScoped.value.map(w => {
  const us = active.value.filter(u => u.ws === w.id)
  return { w, n: us.length, wau: us.filter(u => u.lastActive < 7 * DAY).length }
}).filter(x => x.n >= 3 && x.wau / x.n < 1 / 3 + 0.005))

/* ---------- Acquisition funnel ---------- */
const FUNNEL_WINDOW = 90
const recent = computed(() => wsAll.value.filter(w => -daysFrom(w.since) <= FUNNEL_WINDOW))
// Product activation: BRD milestones (Workspace Created → First Login → First Lead Created → First Deal Created)
const activation = computed(() => {
  const ms = recent.value.map(w => milestones(w, cs.membersOf(w.id)))
  return MILESTONES.map(([k, label]) => {
    const c = ms.filter(m => m[k]).length
    return { label, count: c, pct: pct(c, recent.value.length) }
  })
})
// Commercial: every workspace pays from day one (no free trial), so the funnel is signed up → still subscribed
const commercial = computed(() => {
  const r = recent.value
  const retained = r.filter(w => w.status !== 'Cancelled' && w.status !== 'Cancelling').length
  const cancelling = r.filter(w => w.status === 'Cancelling').length
  const cancelled = r.filter(w => w.status === 'Cancelled').length
  return { signed: r.length, retained, cancelling, cancelled, mrr: r.filter(w => w.status !== 'Cancelled').reduce((x, w) => x + w.mrr, 0) }
})
// Plan adoption by signup month: last 6 months
const months = computed(() => Array.from({ length: 6 }, (_, i) => {
  const d = new Date(TODAY + 'T12:00:00Z'); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - (5 - i))
  const key = d.toISOString().slice(0, 7)
  const list = wsAll.value.filter(w => w.since.slice(0, 7) === key)
  return { key, label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }), total: list.length, parts: PLANS.map(p => ({ plan: p.id, count: list.filter(w => w.plan === p.id).length })) }
}))
</script>

<template>
  <div class="bo-page">
    <div class="bo-between" style="align-items: flex-end">
      <div style="flex: 1 1 300px">
        <h1 class="bo-h1">Users &amp; Engagement</h1>
        <div class="bo-sub">How people use ListaCRM across all workspaces · <strong style="color: var(--bo-text)">as of {{ fmtDate(TODAY) }}</strong></div>
      </div>
      <div class="bo-rowflex" style="align-items: flex-end">
        <div style="width: 150px">
          <label class="bo-flabel" for="usr-plan">Plan</label>
          <select id="usr-plan" v-model="app.filters.plan" class="bo-in">
            <option value="all">All plans</option>
            <option v-for="p in PLANS" :key="p.id" :value="p.id">{{ p.id }}</option>
          </select>
        </div>
        <div style="width: 160px">
          <div class="bo-flabel bo-thtip"><label for="usr-type">Type</label><InfoTip :text="TYPES.map(t => `${t.id}: ${t.help}`).join('\n')" label="What each workspace type means" align="right" /></div>
          <select id="usr-type" v-model="type" class="bo-in">
            <option value="all">All types</option>
            <option v-for="t in TYPES" :key="t.id" :value="t.id">{{ t.id }}</option>
          </select>
        </div>
        <div style="width: 170px">
          <div class="bo-flabel bo-thtip"><label for="usr-status">Status</label><InfoTip :text="STATUS_TIP" label="What each workspace status means" align="right" /></div>
          <select id="usr-status" v-model="wsStatus" class="bo-in">
            <option value="all">All statuses</option>
            <option v-for="o in statusOpts" :key="o.id" :value="o.id" :disabled="!o.count && wsStatus !== o.id">{{ o.id }} ({{ n(o.count) }})</option>
          </select>
        </div>
        <button class="bo-btn" :disabled="!pageFiltered" @click="resetPage">Clear filters</button>
      </div>
    </div>

    <section class="bo-grid-5" aria-label="Workspace and user KPIs">
      <div v-for="k in kpis" :key="k.id" class="bo-card bo-kpi">
        <div class="bo-kpi-head">
          <div class="bo-kpi-label">{{ k.label }}</div>
          <InfoTip :text="k.help" :label="`How ${k.label} is calculated`" align="right" />
        </div>
        <div class="bo-kpi-value">{{ k.value }}</div>
        <div class="bo-delta" :class="k.delta.tone">{{ k.delta.text }}</div>
        <div class="bo-hint">{{ k.sub }}</div>
      </div>
    </section>

    <section class="bo-card bo-pad bo-stack" aria-label="Created in the last 30 days">
      <div>
        <h2 class="bo-h2 bo-thtip">Created in the last 30 days <InfoTip text="What people created across all workspaces in the last 30 days, from the BRD Usage Tracking counters. Invitations come from the workspace member lists." label="About created in the last 30 days" /></h2>
        <div class="bo-hint">Totals across {{ n(liveWs.length) }} active workspaces · the line under each number is how many workspaces did it</div>
      </div>
      <div class="usr-tiles">
        <div v-for="c in created" :key="c.label" class="usr-tile">
          <div class="bo-between"><span class="bo-hint">{{ c.label }}</span><InfoTip :text="c.help" :label="`About ${c.label}`" align="right" /></div>
          <strong class="usr-tile-v">{{ n(c.total) }}</strong>
          <span class="bo-hint" style="font-size: 12px">{{ c.sub || `In ${n(c.ws)} workspaces` }}</span>
        </div>
      </div>
    </section>

    <div class="bo-tabs" role="tablist" aria-label="Users and engagement sections">
      <button v-for="([id, label], i) in TABS" :id="`usr-tab-${id}`" :key="id" class="bo-tab" :class="{ on: tab === id }" role="tab"
        :aria-selected="tab === id" :aria-controls="`usr-panel-${id}`" :tabindex="tab === id ? 0 : -1" @click="tab = id" @keydown="onTabKey($event, i)">
        {{ label }}
      </button>
    </div>

    <!-- ================= Engagement ================= -->
    <section v-if="tab === 'engagement'" id="usr-panel-engagement" role="tabpanel" aria-labelledby="usr-tab-engagement" class="bo-stack" style="gap: 16px">
      <div class="usr-two">
        <div class="bo-card bo-pad bo-stack">
          <div>
            <h2 class="bo-h2 bo-thtip">Daily signups · 30 days <InfoTip text="New workspaces per day (the owner signed up and paid). Cancellations are workspaces whose subscription ended that day." label="About daily signups" /></h2>
            <div class="bo-hint">{{ n(signups30) }} signups · {{ n(cancels30) }} cancellations · net {{ signups30 - cancels30 >= 0 ? '+' : '' }}{{ n(signups30 - cancels30) }}</div>
          </div>
          <div class="usr-legend"><span><i class="usr-sw" style="background: var(--bo-primary)"></i>Signups</span><span><i class="usr-sw" style="background: var(--bo-bad)"></i>Cancellations</span></div>
          <div class="usr-days" role="img" :aria-label="`${signups30} signups and ${cancels30} cancellations in the last 30 days`">
            <div v-for="x in signupsByDay" :key="x.d" class="usr-day" :title="`${fmtDate(x.d)}\nSignups ${x.signups} · Cancellations ${x.cancels}`">
              <div class="b su" :style="{ height: (x.signups / maxDay) * 100 + '%' }"></div>
              <div class="b ca" :style="{ height: (x.cancels / maxDay) * 100 + '%' }"></div>
            </div>
          </div>
          <div class="bo-between bo-hint" style="font-size: 12px"><span>{{ shortDate(days30[0]) }}</span><span>{{ shortDate(days30[29]) }}</span></div>
        </div>

        <div class="bo-card bo-pad bo-stack">
          <div>
            <h2 class="bo-h2 bo-thtip">Role mix <InfoTip text="Active users by their role in the CRM. The role sets what they can see and do." label="About role mix" /></h2>
            <div class="bo-hint">{{ n(active.length) }} active users</div>
          </div>
          <div class="bo-rowflex" style="gap: 20px; align-items: center">
            <div class="bo-donut" :style="{ background: donut }" role="img" :aria-label="roleMix.map(r => `${r.role} ${r.pct}%`).join(', ')"><div class="bo-donut-hole"><strong style="font-size: 18px">{{ n(active.length) }}</strong><span class="bo-hint" style="font-size: 12px">users</span></div></div>
            <div class="bo-stack" style="gap: 8px; flex: 1; min-width: 0">
              <div v-for="r in roleMix" :key="r.role" class="bo-between" style="font-size: 13.5px"><span><i class="usr-sw" :style="{ background: r.color }"></i>{{ r.role }}</span><span><strong>{{ r.pct }}%</strong> <span class="bo-hint">{{ n(r.count) }}</span></span></div>
            </div>
          </div>
        </div>
      </div>

      <div class="usr-eng">
        <div class="bo-card bo-pad bo-stack">
          <div>
            <h2 class="bo-h2 bo-thtip">Active users <InfoTip text="Active means the user signed in and did something in the CRM. Daily, weekly and monthly counts on each Wednesday. Each count includes the smaller ones." label="About active users" /></h2>
            <div class="bo-hint">Last 12 weeks · monthly, weekly and daily active users on each Wednesday</div>
          </div>
          <div class="usr-readouts">
            <div><span><i class="usr-sw" style="background: var(--bo-brand)"></i>Daily active</span><strong>{{ n(act.dau) }}</strong></div>
            <div><span><i class="usr-sw" style="background: var(--bo-primary)"></i>Weekly active</span><strong>{{ n(act.wau) }}</strong></div>
            <div><span><i class="usr-sw" style="background: var(--bo-primary-soft); outline: 1px solid var(--bo-line)"></i>Monthly active</span><strong>{{ n(act.mau) }}</strong></div>
            <div><span class="bo-thtip">Stickiness <InfoTip text="Daily active ÷ monthly active users. Higher means people come back more days each month." label="About stickiness" /></span><strong>{{ pct(act.dau, act.mau) }}%</strong></div>
          </div>
          <div class="usr-chart" role="img" :aria-label="`Active users over 12 weeks. Today: ${act.dau} daily, ${act.wau} weekly, ${act.mau} monthly.`">
            <div v-for="w in weeks" :key="w.week" class="usr-col" :title="`${fmtDate(w.week)}\nMonthly ${n(w.mau)} · Weekly ${n(w.wau)} · Daily ${n(w.dau)}`">
              <div class="usr-bars">
                <div class="b mau" :style="{ height: (w.mau / maxBar) * 100 + '%' }"></div>
                <div class="b wau" :style="{ height: (w.wau / maxBar) * 100 + '%' }"></div>
                <div class="b dau" :style="{ height: (w.dau / maxBar) * 100 + '%' }"></div>
              </div>
              <div class="bo-hint" style="font-size: 12px">{{ shortDate(w.week) }}</div>
            </div>
          </div>
        </div>

        <div class="bo-card bo-pad bo-stack">
          <div>
            <h2 class="bo-h2 bo-thtip">Retention cohort · weekly <InfoTip text="Users grouped by the week they joined. Retained: still active (signed in and did something) in the last 7 days." label="About retention cohorts" /></h2>
            <div class="bo-hint">Joined in each of the last 8 weeks · % active this week</div>
          </div>
          <table class="bo-table dense">
            <thead><tr><th>Joined</th><th style="text-align: right">Users</th><th style="text-align: right">Retained</th></tr></thead>
            <tbody>
              <tr v-for="c in cohorts" :key="c.weeks">
                <td class="nowrap">{{ c.label }}</td>
                <td class="nowrap" style="text-align: right">{{ n(c.size) }}</td>
                <td class="nowrap" style="text-align: right"><span v-if="c.size" class="usr-cell" :class="cohortTone(c.pct)">{{ c.pct }}%</span><span v-else class="bo-hint">—</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="bo-card bo-pad usr-low">
        <div>
          <h2 class="bo-h2 bo-thtip">Low adoption <InfoTip text="Workspaces with 3 or more users where fewer than a third were active in the last 7 days. The list lives in Customers with the other workspace health filters." label="About low adoption" /></h2>
          <div class="bo-hint">3+ users and fewer than a third active this week</div>
        </div>
        <div class="usr-low-v"><span class="bo-kpi-value">{{ n(quiet.length) }}</span><span class="bo-hint">workspaces · {{ money(quiet.reduce((x, q) => x + q.w.mrr, 0)) }} MRR</span></div>
        <RouterLink class="bo-btn" :to="{ name: 'customers', query: { act: 'low' } }">Open in Customers</RouterLink>
      </div>

      <div class="bo-card bo-pad bo-stack" id="feature-usage">
        <div>
          <h2 class="bo-h2 bo-thtip">Feature usage · 30 days <InfoTip text="From the BRD Usage Tracking sheet: each workspace counts how often a feature was used in the last 30 days, and the totals are added up here. High-volume usage is counted, not written to the audit log. Microsite and IDX website come from the workspace record." label="About feature usage" /></h2>
          <div class="bo-hint">{{ n(modules.live) }} active workspaces · how many used each feature, how often, and their share</div>
        </div>
        <div class="bo-filters">
          <div class="bo-fsearch">
            <label class="bo-flabel" for="feat-q">Search</label>
            <input id="feat-q" v-model="fq" class="bo-in" type="search" placeholder="Feature or category" />
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="feat-cat">Category</label><InfoTip text="BRD Category Map: the product area each feature belongs to." label="About categories" /></div>
            <select id="feat-cat" v-model="fcat" class="bo-in">
              <option value="all">All categories</option>
              <option v-for="c in usedCats" :key="c" :value="c">{{ c }} ({{ catCounts[c] }})</option>
            </select>
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="feat-adopt">Adoption</label><InfoTip text="Share of active workspaces that used the feature in the last 30 days. High: 60% or more. Medium: 30–59%. Low: under 30%." label="About adoption levels" /></div>
            <select id="feat-adopt" v-model="fadopt" class="bo-in">
              <option value="all">All levels</option>
              <option v-for="a in ADOPTION" :key="a[0]" :value="a[0]" :disabled="!adoptCount(a[0]) && fadopt !== a[0]">{{ a[1] }} ({{ adoptCount(a[0]) }})</option>
            </select>
          </div>
          <div>
            <label class="bo-flabel" for="feat-sort">Sort by</label>
            <select id="feat-sort" v-model="fsort" class="bo-in"><option v-for="x in FSORTS" :key="x[0]" :value="x[0]">{{ x[1] }}</option></select>
          </div>
          <div class="bo-factions">
            <button class="bo-btn" :disabled="!featFiltered" @click="clearFeat">Clear filters</button>
          </div>
        </div>
        <div class="bo-hint" role="status">Showing {{ n(featView.length) }} of {{ n(featRows.length) }} features</div>
        <div v-if="featView.length" class="bo-tablewrap">
          <table class="bo-table dense">
            <thead>
              <tr>
                <th :aria-sort="ariaSort('name')"><button class="bo-sortbtn" @click="fsort = 'name'">Feature<span aria-hidden="true">{{ sortMark('name') }}</span></button></th>
                <th class="bo-num" style="width: 110px" :aria-sort="ariaSort('total')"><button class="bo-sortbtn" @click="fsort = 'total'">Total<span aria-hidden="true">{{ sortMark('total') }}</span></button></th>
                <th class="bo-num" style="width: 120px" :aria-sort="ariaSort('ws')"><button class="bo-sortbtn" @click="fsort = 'ws'">Workspaces<span aria-hidden="true">{{ sortMark('ws') }}</span></button></th>
                <th class="bo-num" style="width: 140px" :aria-sort="ariaSort('avg')"><span class="bo-thtip" style="justify-content: flex-end"><button class="bo-sortbtn" @click="fsort = 'avg'">Per workspace<span aria-hidden="true">{{ sortMark('avg') }}</span></button><InfoTip text="Average count among the workspaces that used the feature: Total ÷ Workspaces." label="About per workspace" align="right" /></span></th>
                <th style="width: 30%" :aria-sort="ariaSort('share')"><button class="bo-sortbtn" @click="fsort = 'share'">Share of active workspaces<span aria-hidden="true">{{ sortMark('share') }}</span></button></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in featView" :key="m.name">
                <td><div style="font-weight: 600">{{ m.name }}</div><div class="bo-sub2">{{ m.category }}</div></td>
                <td class="bo-num">{{ m.total == null ? '—' : n(m.total) }}</td>
                <td class="bo-num">{{ n(m.count) }}</td>
                <td class="bo-num">{{ avgText(m.avg) }}</td>
                <td><div class="usr-share"><strong>{{ m.pct }}%</strong><div class="bo-bar"><div :style="{ width: m.pct + '%' }"></div></div></div></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="bo-empty usr-empty" role="status">
          <strong>No features match these filters</strong>
          <span class="bo-hint">Try another search, category or adoption level.</span>
          <button class="bo-btn" @click="clearFeat">Clear filters</button>
        </div>
      </div>
    </section>

    <!-- ================= Acquisition funnel ================= -->
    <section v-if="tab === 'acquisition'" id="usr-panel-acquisition" role="tabpanel" aria-labelledby="usr-tab-acquisition" class="bo-stack" style="gap: 16px">
      <div class="usr-two">
        <div class="bo-card bo-pad bo-stack">
          <div>
            <h2 class="bo-h2 bo-thtip">Product activation <InfoTip :text="`Workspaces that signed up in the last ${FUNNEL_WINDOW} days and reached each first-value milestone from the audit log: ${MILESTONES.map(m => m[1]).join(' → ')}.`" label="About product activation" /></h2>
            <div class="bo-hint">{{ n(recent.length) }} workspaces signed up in the last {{ FUNNEL_WINDOW }} days</div>
          </div>
          <div v-for="(s, i) in activation" :key="s.label" class="usr-mod">
            <div class="bo-between"><strong style="font-size: 13.5px">{{ i + 1 }}. {{ s.label }}</strong><span><strong>{{ s.pct }}%</strong> <span class="bo-hint">{{ n(s.count) }}</span></span></div>
            <div class="bo-bar"><div :style="{ width: s.pct + '%' }"></div></div>
          </div>
        </div>

        <div class="bo-card bo-pad bo-stack">
          <div>
            <h2 class="bo-h2 bo-thtip">Commercial conversion <InfoTip text="ListaCRM has no free trial: every workspace pays from signup. Retained: still subscribed today. Cancelling: ends at the end of the paid period." label="About commercial conversion" /></h2>
            <div class="bo-hint">Same {{ n(commercial.signed) }} workspaces · no free trial, every workspace pays from signup</div>
          </div>
          <div v-for="s in [['Signed up and paid', commercial.signed, 100], ['Still subscribed', commercial.retained, pct(commercial.retained, commercial.signed)]]" :key="s[0]" class="usr-mod">
            <div class="bo-between"><strong style="font-size: 13.5px">{{ s[0] }}</strong><span><strong>{{ s[2] }}%</strong> <span class="bo-hint">{{ n(s[1]) }}</span></span></div>
            <div class="bo-bar"><div :style="{ width: s[2] + '%' }"></div></div>
          </div>
          <div class="usr-readouts" style="grid-template-columns: repeat(3, minmax(0, 1fr))">
            <div><span>Cancelling</span><strong>{{ n(commercial.cancelling) }}</strong></div>
            <div><span class="bo-thtip">Logo churn <InfoTip text="Cancelled ÷ signed up in the window." label="About logo churn" /></span><strong>{{ pct(commercial.cancelled, commercial.signed) }}%</strong></div>
            <div><span>MRR from them</span><strong>{{ money(commercial.mrr) }}</strong></div>
          </div>
        </div>
      </div>

      <div class="bo-card bo-pad bo-stack">
        <div>
          <h2 class="bo-h2 bo-thtip">Plan adoption by signup month <InfoTip text="Workspaces that signed up each month, split by the plan they are on today." label="About plan adoption" /></h2>
          <div class="bo-hint">Last 6 months · {{ n(months.reduce((x, m) => x + m.total, 0)) }} signups</div>
        </div>
        <div class="usr-legend"><span v-for="p in PLANS" :key="p.id"><i class="usr-sw" :style="{ background: planColor(p.id) }"></i>{{ p.id }}</span></div>
        <div v-for="m in months" :key="m.key" class="usr-plan">
          <span class="bo-hint" style="width: 40px">{{ m.label }}</span>
          <div class="usr-stack" role="img" :aria-label="`${m.label}: ${m.parts.filter(p => p.count).map(p => `${p.plan} ${p.count}`).join(', ') || 'no signups'}`">
            <div v-for="p in m.parts.filter(x => x.count)" :key="p.plan" :style="{ width: pct(p.count, m.total) + '%', background: planColor(p.plan) }" :title="`${p.plan}: ${p.count}`"></div>
          </div>
          <strong style="width: 40px; text-align: right; font-variant-numeric: tabular-nums">{{ n(m.total) }}</strong>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.bo-grid-5 .bo-kpi-label { white-space: nowrap; }
.usr-empty { display: flex; flex-direction: column; align-items: center; gap: 8px; }
.usr-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.usr-tile { background: var(--bo-bg); border-radius: var(--bo-radius-md); padding: 12px 14px; display: flex; flex-direction: column; gap: 4px; }
.usr-tile-v { font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; }
@media (max-width: 1100px) { .usr-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.usr-low { display: flex; align-items: center; gap: 24px; }
.usr-low > div:first-child { flex: 1; }
.usr-low-v { display: flex; align-items: baseline; gap: 8px; }
.usr-share { display: flex; flex-direction: column; gap: 6px; }
.usr-share strong { text-align: right; font-variant-numeric: tabular-nums; }
.usr-two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; align-items: stretch; }
.usr-eng { display: grid; grid-template-columns: minmax(0, 1fr) 400px; gap: 16px; align-items: stretch; }
@media (max-width: 1100px) { .usr-eng, .usr-two { grid-template-columns: 1fr; } }
.usr-readouts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.usr-readouts > div { background: var(--bo-bg); border-radius: var(--bo-radius-md); padding: 8px 10px; font-size: 12.5px; color: var(--bo-muted); display: flex; flex-direction: column; gap: 2px; }
.usr-readouts strong { color: var(--bo-text); font-size: 15px; font-variant-numeric: tabular-nums; }
.usr-sw { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; vertical-align: -1px; }
.usr-legend { display: flex; flex-wrap: wrap; gap: 16px; font-size: 12.5px; color: var(--bo-muted); }
.usr-chart { display: flex; justify-content: space-between; gap: 6px; padding-top: 8px; }
.usr-col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
.usr-bars { position: relative; height: 170px; width: 30px; max-width: 100%; }
.usr-bars .b { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 3px 3px 0 0; }
.usr-bars .mau { background: var(--bo-primary-soft); }
.usr-bars .wau { background: var(--bo-primary); }
.usr-bars .dau { background: var(--bo-brand); }
.usr-days { display: flex; align-items: flex-end; gap: 3px; height: 150px; }
.usr-day { flex: 1; height: 100%; display: flex; align-items: flex-end; gap: 1px; min-width: 0; }
.usr-day .b { flex: 1; border-radius: 2px 2px 0 0; min-height: 0; }
.usr-day .su { background: var(--bo-primary); }
.usr-day .ca { background: var(--bo-bad); }
.usr-mod { display: flex; flex-direction: column; gap: 6px; padding: 4px 0; }
.usr-cell { display: inline-block; min-width: 48px; padding: 2px 8px; border-radius: var(--bo-radius-sm, 6px); font-weight: 600; font-variant-numeric: tabular-nums; text-align: center; }
.usr-cell { background: var(--bo-primary); color: var(--bo-on-primary); width: 72px; }
.usr-cell.l2 { background: color-mix(in srgb, var(--bo-primary) 82%, transparent); }
.usr-cell.l3 { background: color-mix(in srgb, var(--bo-primary) 66%, transparent); }
.usr-cell.l4 { background: color-mix(in srgb, var(--bo-primary) 50%, transparent); }
.usr-plan { display: flex; align-items: center; gap: 12px; }
.usr-stack { flex: 1; display: flex; height: 18px; border-radius: 4px; overflow: hidden; background: var(--bo-neutral-soft); }
@media (max-width: 900px) { .usr-readouts { grid-template-columns: 1fr 1fr; } }
</style>
