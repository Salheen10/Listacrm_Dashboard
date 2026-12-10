<script setup>
// Customers: every workspace (brokerages, teams, solo agents) and the operator activity on them.
// Built from the Figma page "Customers" (screen 01 · Directory). Rows open the Workspace 360 page.
import { computed, ref, watch, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore } from '../store'
import { useCustomersStore } from '../store/customers'
import { money, fmtDate, fmtDateTime } from '../utils/format'
import InfoTip from '../components/InfoTip.vue'
import RowMenu from '../components/RowMenu.vue'
import DateRangeFilter from '../components/DateRangeFilter.vue'
import { inRange } from '../utils/dateRange'
import { PLANS, ADDONS, planById } from '../data/catalog'
import { SUB_STATUSES, SEAT_LEVELS, subTone, subNote, ago, seatLevel, daysFrom, PAID, TODAY, RENEWALS, renewalOf, renewalLabel } from '../data/subscriptions'
import { DAY } from '../data/users'
import { useIdxStore } from '../store/idx'
import { siteState } from '../data/idx'

const app = useAppStore()
const cs = useCustomersStore()
cs.seedAll() // Low adoption needs every workspace's members (seeded once, never inside a computed)
const idx = useIdxStore()
// Microsites filter: each microsite has one IDX request, and it can be published only when that request is paid
const SITE_FILTERS = [
  ['published', 'Has a published microsite', (rs, w) => rs.some(r => siteState(r, w.access).label === 'Published')],
  ['approval', 'IDX waiting for admin approval', rs => rs.some(r => r.status === 'Admin approval')],
  ['payment', 'IDX compliant, not paid', rs => rs.some(r => r.status === 'Payment')],
  ['unpublished', 'Paid, microsite not published', (rs, w) => rs.some(r => r.status === 'Published' && siteState(r, w.access).label !== 'Published')],
  ['none', 'No microsite', rs => !rs.length]
]
const route = useRoute()
const router = useRouter()
const planColor = id => planById(id)?.color || '#94a3b8'
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)

const STATUSES = [...SUB_STATUSES, { id: 'Suspended', tone: 'bad', help: 'An operator suspended the workspace. Members cannot sign in until it is reactivated. Billing keeps its schedule.' }]
const STATUS_TIP = STATUSES.map(s => `${s.id}: ${s.help}`).join('\n')
const toneOf = w => (w.access === 'Suspended' ? 'bad' : subTone(w.access))
// Every status line carries its date: when it renews, ends, retries or was suspended
// The year shows only when it is not the current one (annual plans renew next year)
const md = iso => (!iso ? '—' : iso.slice(0, 4) === TODAY.slice(0, 4) ? fmtDate(iso).replace(/, \d{4}$/, '') : fmtDate(iso))
const noteOf = w => {
  if (w.access === 'Suspended') return `Since ${md(w.suspension.at)} · ${w.suspension.reason}`
  if (w.access === 'Cancelled') return `Ended ${md(w.endsAt)}${w.reason ? ' · ' + w.reason : ''}`
  if (w.access === 'Cancelling') return `Ends ${md(w.endsAt || w.renews)} · ${w.cancellation ? 'By operator' : w.reason}`
  if (w.access === 'Grace period') return subNote(w)
  return w.scheduled ? subNote(w) : renewalOf(w, w.access) === 'manual' ? `Renewal due ${md(w.renews)}` : `Renews ${md(w.renews)}`
}

/* ---------- Page filters ---------- */
// Plan is the only page filter: the workspace type follows from it (Starter = solo, Growth = team, Brokerage/Enterprise = brokerage)
const scoped = computed(() => cs.list.filter(w => app.filters.plan === 'all' || w.plan === app.filters.plan))
const live = computed(() => scoped.value.filter(w => w.access !== 'Cancelled'))

/* ---------- KPIs ---------- */
const kpis = computed(() => {
  const l = live.value
  const by = t => l.filter(w => w.type === t).length
  const fresh = l.filter(w => daysFrom(w.since) >= -30)
  const low = l.filter(w => lowAdoption.value.has(w.id))
  const susp = l.filter(w => w.access === 'Suspended')
  return [
    { id: 'all', label: 'Workspaces', value: l.length.toLocaleString(), sub: `${by('Brokerage')} brokerages · ${by('Team')} teams · ${by('Solo agent')} solo`,
      help: 'Workspaces that are not cancelled: active, grace period, cancelling and suspended. Brokerages are on the Brokerage or Enterprise plan, teams on Growth and solo agents on Starter.' },
    { id: 'new', label: 'New in 30 days', value: fresh.length, sub: `${money(fresh.reduce((x, w) => x + w.mrr, 0))} new MRR`,
      help: 'Workspaces created in the last 30 days, whatever their status now.' },
    { id: 'low', label: 'Low adoption', value: low.length, sub: 'Under a third active this week', tone: low.length ? 'warn' : '', filter: () => { clearFilters(); act.value = 'low' },
      help: 'Workspaces with 3 or more users where fewer than a third of them were active in the last 7 days.' },
    { id: 'susp', label: 'Suspended', value: susp.length, sub: `Billing ${susp.filter(w => ['Billing', 'Chargeback'].includes(w.suspension.reason)).length} · Other ${susp.filter(w => !['Billing', 'Chargeback'].includes(w.suspension.reason)).length}`, tone: susp.length ? 'bad' : '', filter: () => { clearFilters(); status.value = 'Suspended' },
      help: 'Workspaces an operator suspended. Members cannot sign in until the workspace is reactivated. Billing and chargebacks are counted as billing reasons.' }
  ]
})
const openKpi = k => { if (!k.filter) return; tab.value = 'dir'; k.filter() }

/* ---------- Tabs ---------- */
const TABS = [['dir', 'Directory'], ['activity', 'Activity']]
const tab = ref(TABS.some(t => t[0] === route.query.tab) ? route.query.tab : 'dir')
watch(tab, t => router.replace({ query: { ...route.query, tab: t } }))
const onTabKey = (e, i) => {
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!d) return
  const next = TABS[(i + d + TABS.length) % TABS.length][0]
  tab.value = next
  nextTick(() => document.getElementById(`cus-tab-${next}`)?.focus())
}

/* ---------- Directory filters ---------- */
const q = ref(route.query.q || '')
const status = ref('all'), act = ref(route.query.act === 'low' ? 'low' : 'all')
// Low adoption: 3+ active users and fewer than a third of them active this week (a workspace-level signal, so it lives here, not in Users & Engagement)
const lowAdoption = computed(() => {
  const by = {}
  for (const u of cs.users) if (u.status === 'Active') { const x = (by[u.ws] ||= { n: 0, wau: 0 }); x.n++; if (u.lastActive < 7 * DAY) x.wau++ }
  return new Set(Object.entries(by).filter(([, x]) => x.n >= 3 && x.wau / x.n < 1 / 3 + 0.005).map(([id]) => id))
})
const seatUse = ref('all'), addon = ref('all'), city = ref('all'), sites = ref('all'), cycle = ref('all'), renew = ref('all')
const RENEW_TIP = RENEWALS.map(r => `${r[1]}: ${r[2]}`).join('\n')
const showMore = ref(false)
const CITY_LIST = computed(() => [...new Set(cs.list.map(w => w.city))].sort())
const moreCount = computed(() => [cycle, renew, addon, sites, city].filter(r => r.value !== 'all').length)
const hasFilters = computed(() => !!q.value || [status, act, seatUse, cycle, renew, addon, sites, city].some(r => r.value !== 'all'))
const clearFilters = () => { q.value = ''; status.value = act.value = seatUse.value = cycle.value = renew.value = addon.value = sites.value = city.value = 'all' }
const statusCounts = computed(() => Object.fromEntries(STATUSES.map(s => [s.id, scoped.value.filter(w => w.access === s.id).length])))
const filtered = computed(() => {
  const t = q.value.trim().toLowerCase()
  return scoped.value.filter(w => {
    if (t && ![w.name, w.owner, w.email, w.id].some(x => x.toLowerCase().includes(t))) return false
    if (status.value !== 'all' && w.access !== status.value) return false
    if (act.value === 'low' && !lowAdoption.value.has(w.id)) return false
    if (seatUse.value !== 'all' && seatLevel(w.seats) !== seatUse.value) return false
    if (cycle.value !== 'all' && w.interval !== cycle.value) return false
    if (renew.value !== 'all' && renewalOf(w, w.access) !== renew.value) return false
    if (addon.value === 'none' && w.addons.length) return false
    if (addon.value !== 'all' && addon.value !== 'none' && !w.addons.some(a => a.id === addon.value)) return false
    if (city.value !== 'all' && w.city !== city.value) return false
    if (sites.value !== 'all' && !SITE_FILTERS.find(f => f[0] === sites.value)[2](idx.ofWorkspace(w.id), w)) return false
    return true
  })
})
const page = ref(1), pageSize = ref(10)
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
watch([filtered, pageSize], () => { page.value = 1 })
const summary = computed(() => {
  const f = filtered.value
  return `${f.filter(w => w.access === 'Active').length} active · ${f.filter(w => lowAdoption.value.has(w.id)).length} low adoption · ${money(f.reduce((x, w) => x + (w.access === 'Suspended' ? 0 : w.mrr), 0))} MRR`
})
const open = w => router.push({ name: 'customers-workspace', params: { id: w.id } })
// Row actions (⋮): same wording and confirmations as the workspace's More actions. Suspend and cancel open their confirm dialog on the workspace page.
const wsItems = w => [
  { key: 'view', label: 'View workspace', hint: 'Overview, members, websites, billing and audit log' },
  w.access === 'Suspended'
    ? { key: 'reactivate', label: 'Reactivate workspace', hint: 'Members can sign in again', sep: true }
    : { key: 'suspend', label: 'Suspend workspace', hint: w.access === 'Cancelled' ? 'The workspace is cancelled' : 'Signs everyone out · Admin only', danger: true, disabled: w.access === 'Cancelled', sep: true },
  w.cancellation
    ? { key: 'withdraw', label: 'Withdraw cancellation', hint: 'Keeps the subscription running' }
    : { key: 'cancel', label: 'Cancel workspace', hint: w.status === 'Cancelled' ? 'Already cancelled' : 'Ends billing · nothing is deleted · Admin only', danger: true, disabled: w.status === 'Cancelled' }
]
const wsAct = (k, w) => router.push({ name: 'customers-workspace', params: { id: w.id }, query: k === 'view' ? {} : { do: k } })
const resetPage = () => { app.filters.plan = 'all'; clearFilters(); clearActivity() }

/* ---------- Activity ---------- */
const aq = ref(''), aAction = ref('all'), aActor = ref('all'), aWhen = ref('all'), aFrom = ref(''), aTo = ref('')
const aHas = computed(() => !!aq.value || [aAction, aActor, aWhen].some(r => r.value !== 'all'))
const clearActivity = () => { aq.value = aFrom.value = aTo.value = ''; aAction.value = aActor.value = aWhen.value = 'all' }
const ACTIONS = computed(() => [...new Set(cs.log.map(e => e.action))].sort())
const ACTORS = computed(() => [...new Set(cs.log.map(e => e.actor))].sort())
const nameOf = id => cs.byId(id)?.name || id
const activity = computed(() => {
  const t = aq.value.trim().toLowerCase()
  const ids = new Set(scoped.value.map(w => w.id))
  return cs.log.filter(e => ids.has(e.ws) &&
    (aAction.value === 'all' || e.action === aAction.value) && (aActor.value === 'all' || e.actor === aActor.value) &&
    inRange(e.at, aWhen.value, aFrom.value, aTo.value, TODAY) &&
    (!t || [nameOf(e.ws), e.detail, e.action].some(x => x.toLowerCase().includes(t))))
})
const actTone = e => ({ bad: 'bad', ok: 'ok', warn: 'warn', info: 'info' })[e.tone] || 'neutral'
</script>

<template>
  <div class="bo-page">
    <div class="bo-between" style="align-items: flex-end">
      <div style="flex: 1 1 300px">
        <h1 class="bo-h1">Customers</h1>
        <div class="bo-sub">Every workspace: brokerages, teams and solo agents · <strong style="color: var(--bo-text)">as of {{ fmtDate('2026-10-07') }}</strong></div>
      </div>
      <div class="bo-rowflex" style="align-items: flex-end">
        <div style="width: 150px">
          <label class="bo-flabel" for="cus-plan">Plan</label>
          <select id="cus-plan" v-model="app.filters.plan" class="bo-in">
            <option value="all">All plans</option>
            <option v-for="p in PLANS" :key="p.id" :value="p.id">{{ p.id }}</option>
          </select>
        </div>
        <button class="bo-btn" @click="resetPage">Reset</button>
      </div>
    </div>

    <section class="bo-grid-4" aria-label="Customer KPIs">
      <div v-for="k in kpis" :key="k.id" class="bo-card bo-kpi" :class="{ click: k.filter }" :tabindex="k.filter ? 0 : undefined" :role="k.filter ? 'button' : undefined"
        :aria-label="k.filter ? `${k.label}: ${k.value}. Show these workspaces` : undefined" @click="openKpi(k)" @keydown.enter="openKpi(k)">
        <div class="bo-kpi-head">
          <div class="bo-kpi-label">{{ k.label }}</div>
          <InfoTip :text="k.help" :label="`How ${k.label} is calculated`" align="right" />
        </div>
        <div class="bo-kpi-value" :style="k.tone === 'bad' ? { color: 'var(--bo-bad)' } : null">{{ k.value }}</div>
        <div class="bo-hint">{{ k.sub }}</div>
      </div>
    </section>

    <div class="bo-tabs" role="tablist" aria-label="Customers sections">
      <button v-for="([id, label], i) in TABS" :id="`cus-tab-${id}`" :key="id" class="bo-tab" :class="{ on: tab === id }" role="tab"
        :aria-selected="tab === id" :aria-controls="`cus-panel-${id}`" :tabindex="tab === id ? 0 : -1" @click="tab = id" @keydown="onTabKey($event, i)">
        {{ label }}<span class="n">{{ id === 'dir' ? scoped.length : activity.length }}</span>
      </button>
    </div>

    <!-- ================= Directory ================= -->
    <section v-if="tab === 'dir'" id="cus-panel-dir" role="tabpanel" aria-labelledby="cus-tab-dir" class="bo-card">
      <div class="bo-pad bo-stack" style="padding-bottom: 14px">
        <div>
          <h2 class="bo-h2">Workspaces <span class="bo-hint" style="font-weight: 400">· {{ filtered.length }} of {{ scoped.length }}</span></h2>
          <div class="bo-hint">{{ summary }} · select a row to open the workspace</div>
        </div>
        <div class="bo-filters">
          <div class="bo-fsearch">
            <label class="bo-flabel" for="cus-q">Search</label>
            <input id="cus-q" v-model="q" class="bo-in" type="search" placeholder="Workspace, owner, email or ID" />
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="cus-status">Status</label><InfoTip :text="STATUS_TIP" label="What each status means" /></div>
            <select id="cus-status" v-model="status" class="bo-in">
              <option value="all">All statuses</option>
              <option v-for="s in STATUSES" :key="s.id" :value="s.id">{{ s.id }} ({{ statusCounts[s.id] }})</option>
            </select>
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="cus-seat">Seat usage</label><InfoTip :text="SEAT_LEVELS.map(l => `${l.label}: ${l.help}`).join('\n')" label="What each seat usage level means" /></div>
            <select id="cus-seat" v-model="seatUse" class="bo-in">
              <option value="all">All levels</option>
              <option v-for="l in SEAT_LEVELS" :key="l.id" :value="l.id">{{ l.label }}</option>
            </select>
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="cus-act">Adoption</label><InfoTip text="Low adoption: 3 or more users and fewer than a third of them active in the last 7 days." label="About adoption" /></div>
            <select id="cus-act" v-model="act" class="bo-in">
              <option value="all">All workspaces</option>
              <option value="low">Low adoption</option>
            </select>
          </div>
          <template v-if="showMore">
            <div>
              <label class="bo-flabel" for="cus-cycle">Billing cycle</label>
              <select id="cus-cycle" v-model="cycle" class="bo-in">
                <option value="all">Monthly and annual</option>
                <option value="Monthly">Monthly</option>
                <option value="Annual">Annual</option>
              </select>
            </div>
            <div>
              <div class="bo-flabel bo-thtip"><label for="cus-renew">Renewal</label><InfoTip :text="RENEW_TIP" label="What each renewal type means" /></div>
              <select id="cus-renew" v-model="renew" class="bo-in">
                <option value="all">Any renewal</option>
                <option v-for="r in RENEWALS" :key="r[0]" :value="r[0]">{{ r[1] }}</option>
              </select>
            </div>
            <div>
              <label class="bo-flabel" for="cus-addon">Add-on</label>
              <select id="cus-addon" v-model="addon" class="bo-in">
                <option value="all">Any add-on</option><option value="none">No add-ons</option>
                <option v-for="a in ADDONS" :key="a.id" :value="a.id">{{ a.id }}</option>
              </select>
            </div>
            <div>
              <div class="bo-flabel bo-thtip"><label for="cus-sites">Microsites</label><InfoTip text="Each microsite has one IDX request. It can be published only when the request is IDX compliant and paid, and the domain is verified." label="About microsites" /></div>
              <select id="cus-sites" v-model="sites" class="bo-in">
                <option value="all">Any</option>
                <option v-for="f in SITE_FILTERS" :key="f[0]" :value="f[0]">{{ f[1] }}</option>
              </select>
            </div>
            <div>
              <label class="bo-flabel" for="cus-city">City</label>
              <select id="cus-city" v-model="city" class="bo-in">
                <option value="all">All cities</option>
                <option v-for="c in CITY_LIST" :key="c" :value="c">{{ c }}</option>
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
              <th><span class="bo-thtip">Status <InfoTip :text="STATUS_TIP" label="What each status means" /></span></th>
              <th class="bo-num"><span class="bo-thtip">MRR <InfoTip text="Monthly recurring revenue: plan, extra seats and add-ons. Annual plans are divided by 12. Cancelled workspaces show $0." label="About MRR" /></span></th>
              <th><span class="bo-thtip">Seats <InfoTip text="Members using a seat ÷ paid seats (included + extra). Pending invitations do not use a seat." label="About seats" /></span></th>
              <th>Owner</th>
              <th class="bo-act">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="w in paged" :key="w.id" class="click" tabindex="0" :aria-label="`Open ${w.name}`" @click="open(w)" @keydown.enter="open(w)">
              <td style="min-width: 180px">
                <div style="font-weight: 600">{{ w.name }}</div>
                <div class="bo-sub2">{{ w.type }} · {{ w.city }}</div>
              </td>
              <td class="nowrap">
                <div style="font-weight: 600"><i class="bo-dot" :style="{ background: planColor(w.plan) }"></i>{{ w.plan }}</div>
                <div class="bo-sub2">{{ w.interval }} · {{ renewalLabel(w, w.access) }}</div>
              </td>
              <td class="nowrap">
                <span class="bo-pill" :class="toneOf(w)">{{ w.access }}</span>
                <div class="bo-sub2">{{ noteOf(w) }}</div>
              </td>
              <td class="bo-num nowrap" style="font-weight: 700">{{ money(w.mrr) }}</td>
              <td style="min-width: 110px">
                <template v-if="w.access !== 'Cancelled'">
                  <div class="bo-between" style="font-size: 12.5px"><span><strong>{{ w.seats.used }}</strong> / {{ w.seats.paid }}</span><span class="bo-hint">{{ pct(w.seats.used, w.seats.paid) }}%</span></div>
                  <div class="bo-seatbar sm" :class="w.plan === 'Starter' ? 'ok' : seatLevel(w.seats)"><div :style="{ width: pct(w.seats.used, w.seats.paid) + '%' }"></div></div>
                </template>
                <span v-else class="bo-hint">—</span>
              </td>
              <td style="min-width: 170px">
                <div>{{ w.owner }}</div>
                <div class="bo-sub2">{{ w.email }}</div>
              </td>
              <td class="bo-act" @click.stop @keydown.enter.stop>
                <RowMenu :label="`Actions for ${w.name}`" :title="w.name" :items="wsItems(w)" @select="k => wsAct(k, w)" />
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!paged.length" class="bo-empty">
          <div style="font-weight: 600; color: var(--bo-text)">No workspaces match these filters.</div>
          <div style="margin: 4px 0 12px">Try another status, filter or search.</div>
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
        <nav v-if="pages > 1" class="pages" aria-label="Workspace pages">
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
    <section v-if="tab === 'activity'" id="cus-panel-activity" role="tabpanel" aria-labelledby="cus-tab-activity" class="bo-card">
      <div class="bo-pad bo-stack" style="padding-bottom: 14px">
        <div>
          <h2 class="bo-h2 bo-thtip">Operator activity <InfoTip text="Every action operators take on a workspace: profile edits, notes, suspensions, cancellations, invitations, password resets and member changes. It is the customer part of the audit log and cannot be edited." label="About operator activity" /></h2>
          <div class="bo-hint">Newest first</div>
        </div>
        <div class="bo-filters">
          <div class="bo-fsearch">
            <label class="bo-flabel" for="cus-aq">Search</label>
            <input id="cus-aq" v-model="aq" class="bo-in" type="search" placeholder="Workspace or detail" />
          </div>
          <DateRangeFilter id="cus-aw" v-model:when="aWhen" v-model:from="aFrom" v-model:to="aTo" :max="TODAY" />
          <div>
            <label class="bo-flabel" for="cus-aa">Action</label>
            <select id="cus-aa" v-model="aAction" class="bo-in"><option value="all">All actions</option><option v-for="a in ACTIONS" :key="a" :value="a">{{ a }}</option></select>
          </div>
          <div>
            <label class="bo-flabel" for="cus-ab">Operator</label>
            <select id="cus-ab" v-model="aActor" class="bo-in"><option value="all">All operators</option><option v-for="a in ACTORS" :key="a" :value="a">{{ a }}</option></select>
          </div>
          <div class="bo-factions">
            <button class="bo-btn" :disabled="!aHas" @click="clearActivity">Clear filters</button>
          </div>
        </div>
      </div>
      <div class="bo-tablewrap">
        <table class="bo-table roomy dense">
          <thead><tr><th>When</th><th>Action</th><th>Workspace</th><th>Detail</th><th>Operator</th></tr></thead>
          <tbody>
            <tr v-for="(e, i) in activity" :key="i" class="click" tabindex="0" @click="router.push({ name: 'customers-workspace', params: { id: e.ws } })" @keydown.enter="router.push({ name: 'customers-workspace', params: { id: e.ws } })">
              <td class="nowrap bo-hint">{{ fmtDateTime(e.at) }}</td>
              <td class="nowrap"><span class="bo-pill" :class="actTone(e)">{{ e.action }}</span></td>
              <td class="nowrap" style="font-weight: 600">{{ nameOf(e.ws) }}</td>
              <td>{{ e.detail }}</td>
              <td class="nowrap">{{ e.actor }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="!activity.length" class="bo-empty">
          <div style="font-weight: 600; color: var(--bo-text)">No activity matches these filters.</div>
        </div>
      </div>
    </section>
  </div>
</template>
