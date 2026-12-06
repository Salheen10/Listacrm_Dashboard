<script setup>
// IDX Requests: every IDX request (one per microsite) from submission to Published. Statuses, Change state (any
// status, note required) and Reject (reason required) match the live Backoffice. There is no SLA.
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useIdxStore } from '../store/idx'
import { useCustomersStore } from '../store/customers'
import { fmtDate, fmtDateTime } from '../utils/format'
import InfoTip from '../components/InfoTip.vue'
import BoDialog from '../components/BoDialog.vue'
import { STATUSES, FLOW, CLOSED, statusOf, isOpen, isPaid, siteState, daysSince, TODAY } from '../data/idx'

const idx = useIdxStore()
const cs = useCustomersStore()
const route = useRoute()
const router = useRouter()
const STATUS_TIP = STATUSES.map(s => `${s.id}: ${s.help}`).join('\n')
const site = r => siteState(r, cs.byId(r.wsId)?.access)
const lastEntry = r => r.history[r.history.length - 1]

/* ---------- KPIs (each one filters the queue) ---------- */
const all = computed(() => idx.list)
const count = s => all.value.filter(r => r.status === s).length
const kpis = computed(() => {
  const a = all.value, pub = a.filter(isPaid)
  const live = pub.filter(r => site(r).label === 'Published').length
  return [
    { id: 'all', label: 'Total requests', value: a.length, sub: `${a.filter(isOpen).length} open · ${pub.length} published · ${a.filter(r => CLOSED.includes(r.status)).length} closed`, help: 'Every IDX request. One request per microsite.', go: () => pickView('all') },
    { id: 'Admin approval', label: 'Admin approval', value: count('Admin approval'), sub: 'Waiting for the workspace owner', help: statusOf('Admin approval').help, go: () => pickStatus('Admin approval') },
    { id: 'Payment', label: 'Payment', value: count('Payment'), sub: 'IDX compliant, not paid yet', help: statusOf('Payment').help, go: () => pickStatus('Payment') },
    { id: 'Published', label: 'Published', value: pub.length, sub: `${live} microsites live · ${pub.length - live} not published yet`, help: 'IDX compliant and paid. The agent publishes the microsite after the domain is verified.', go: () => pickView('live') },
    { id: 'closed', label: 'Rejected and revoked', value: count('Rejected') + count('Revoked'), sub: `${count('Rejected')} rejected · ${count('Revoked')} revoked`, help: `${statusOf('Rejected').help}\n${statusOf('Revoked').help}`, go: () => pickView('closed') }
  ]
})

/* ---------- Queue ---------- */
const VIEWS = [['open', 'Open', 'Requests that are not Published, Rejected or Revoked.'], ['live', 'Published', 'IDX compliant and paid.'], ['closed', 'Rejected and revoked', 'Closed requests.'], ['all', 'All', 'Every request.']]
const view = ref(VIEWS.some(v => v[0] === route.query.view) ? route.query.view : 'open')
watch(view, v => router.replace({ query: { ...route.query, view: v } }))
const inView = (r, v) => (v === 'open' ? isOpen(r) : v === 'live' ? isPaid(r) : v === 'closed' ? CLOSED.includes(r.status) : true)
const viewCount = v => all.value.filter(r => inView(r, v)).length
const pickView = v => { clearFilters(); view.value = v; scrollQueue() }
const pickStatus = s => { clearFilters(); view.value = 'all'; status.value = s; scrollQueue() }
const scrollQueue = () => nextTick(() => document.getElementById('idx-queue')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))

const q = ref(typeof route.query.q === 'string' ? route.query.q : ''), status = ref('all'), type = ref('all'), product = ref('all'), submitted = ref('all'), showMore = ref(false)
const moreCount = computed(() => [product, submitted].filter(x => x.value !== 'all').length)
const hasFilters = computed(() => !!q.value || [status, type, product, submitted].some(x => x.value !== 'all'))
const clearFilters = () => { q.value = ''; status.value = type.value = product.value = submitted.value = 'all' }
const inViewList = computed(() => all.value.filter(r => inView(r, view.value)))
const statusCounts = computed(() => Object.fromEntries(STATUSES.map(s => [s.id, inViewList.value.filter(r => r.status === s.id).length])))

const SORTS = [['changed', 'Last change, newest'], ['new', 'Submitted, newest'], ['old', 'Submitted, oldest'], ['ws', 'Workspace A–Z']]
const sort = ref('changed')
const sorters = {
  changed: (a, b) => (a.updated < b.updated ? 1 : -1),
  new: (a, b) => (a.history[0].at < b.history[0].at ? 1 : -1),
  old: (a, b) => (a.history[0].at < b.history[0].at ? -1 : 1),
  ws: (a, b) => a.workspace.localeCompare(b.workspace)
}
const headSort = k => { sort.value = k === 'submitted' ? (sort.value === 'new' ? 'old' : 'new') : k }
const ariaSort = k => k === 'submitted' ? (sort.value === 'new' ? 'descending' : sort.value === 'old' ? 'ascending' : 'none') : sort.value === k ? (k === 'ws' ? 'ascending' : 'descending') : 'none'

const filtered = computed(() => {
  const t = q.value.trim().toLowerCase().replace(/^#/, '')
  return inViewList.value.filter(r => {
    if (t && ![r.id.slice(1), r.workspace, r.requester, r.email, r.domain, r.brokerage].some(x => x.toLowerCase().includes(t))) return false
    if (status.value !== 'all' && r.status !== status.value) return false
    if (type.value !== 'all' && r.type !== type.value) return false
    if (product.value !== 'all' && r.product !== product.value) return false
    if (submitted.value !== 'all' && daysSince(r.submitted) > +submitted.value) return false
    return true
  }).sort(sorters[sort.value])
})
const page = ref(1), pageSize = ref(10)
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
watch([filtered, pageSize], () => { page.value = 1 })

/* ---------- Request panel: Details and Activity log ---------- */
const active = ref(null), panelTab = ref('details')
const closeBtn = ref(null)
let lastFocus = null
const openReq = (r, t = 'details') => { lastFocus = document.activeElement; active.value = r.id; panelTab.value = t; nextTick(() => closeBtn.value?.focus()) }
const closeReq = () => { active.value = null; nextTick(() => lastFocus?.focus?.()) }
const cur = computed(() => active.value && idx.byId(active.value))
const onKey = e => { if (e.key === 'Escape' && active.value && !dlg.value) closeReq() }
onMounted(() => { document.addEventListener('keydown', onKey); if (route.query.id) { const r = idx.byId('#' + String(route.query.id).replace('#', '')); if (r) openReq(r, route.query.panel === 'log' ? 'log' : 'details') } })
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
const stepState = (r, s) => {
  const i = FLOW.indexOf(s), at = FLOW.indexOf(r.status)
  if (at < 0) return r.history.some(h => h.to === s) ? 'done' : 'todo'
  return i < at ? 'done' : i === at ? 'now' : 'todo'
}
const histTitle = h => h.kind === 'submitted' ? 'IDX request submitted' : h.kind === 'rejected' ? 'IDX request rejected' : h.kind === 'undo' ? 'Change undone' : 'IDX request status changed'
const histTone = h => h.kind === 'rejected' ? 'bad' : h.to === 'Published' ? 'ok' : h.kind === 'undo' ? 'warn' : 'info'
const openWs = r => router.push({ name: 'customers-workspace', params: { id: r.wsId }, query: { tab: 'websites' } })

/* ---------- Change state / Reject ---------- */
const dlg = ref(null), form = ref({}), tried = ref(false)
const nextOf = r => { const i = FLOW.indexOf(r.status); return i >= 0 && i < FLOW.length - 1 ? FLOW[i + 1] : '' }
const openChange = r => { form.value = { r, to: nextOf(r), note: '' }; tried.value = false; dlg.value = 'change' }
const openReject = r => { form.value = { r, reason: '' }; tried.value = false; dlg.value = 'reject' }
const errors = computed(() => {
  const f = form.value, e = {}
  if (dlg.value === 'change') {
    if (!f.to) e.to = 'Choose the new status.'
    if (!f.note?.trim()) e.note = 'Add a note. It is saved in the activity log.'
  }
  if (dlg.value === 'reject' && !f.reason?.trim()) e.reason = 'Add the reason. It is saved in the activity log.'
  return e
})
const toast = ref(null)
let tt
const flash = (title, msg, undo) => { clearTimeout(tt); toast.value = { title, msg, undo }; tt = setTimeout(() => (toast.value = null), 8000) }
const submit = () => {
  tried.value = true
  if (Object.keys(errors.value).length) return
  const f = form.value
  if (dlg.value === 'change') { const from = f.r.status; flash('Status changed', `${f.r.id} · ${from} → ${f.to}`, idx.change(f.r.id, f.to, f.note.trim())) }
  else flash('Request rejected', `${f.r.id} · ${f.r.domain}`, idx.reject(f.r.id, f.reason.trim()))
  dlg.value = null
}
const runUndo = () => { toast.value?.undo?.(); toast.value = null }
</script>

<template>
  <div class="bo-page">
    <div>
      <h1 class="bo-h1">IDX Requests</h1>
      <div class="bo-sub">Agent and broker requests for an IDX microsite, from submission to published · <strong style="color: var(--bo-text)">as of {{ fmtDate(TODAY) }}</strong></div>
    </div>

    <section class="bo-grid-5" aria-label="IDX request KPIs">
      <div v-for="k in kpis" :key="k.id" class="bo-card bo-kpi click" tabindex="0" role="button" :aria-label="`${k.label}: ${k.value}. Show these requests`" @click="k.go()" @keydown.enter="k.go()">
        <div class="bo-kpi-head">
          <div class="bo-kpi-label">{{ k.label }}</div>
          <InfoTip :text="k.help" :label="`About ${k.label}`" align="right" />
        </div>
        <div class="bo-kpi-value">{{ k.value }}</div>
        <div class="bo-hint">{{ k.sub }}</div>
      </div>
    </section>

    <section id="idx-queue" class="bo-card" aria-labelledby="idx-q-h">
      <div class="bo-pad bo-stack" style="padding-bottom: 14px">
        <div>
          <h2 id="idx-q-h" class="bo-h2">Request queue <span class="bo-hint" style="font-weight: 400">· {{ filtered.length }} of {{ inViewList.length }}</span></h2>
          <div class="bo-hint">{{ VIEWS.find(v => v[0] === view)[2] }} Select a row to open the request.</div>
        </div>
        <div class="bo-segs compact" role="tablist" aria-label="Queue views">
          <button v-for="v in VIEWS" :key="v[0]" class="bo-seg" :class="{ on: view === v[0] }" role="tab" :aria-selected="view === v[0]" @click="view = v[0]">
            {{ v[1] }} <span class="bo-count">{{ viewCount(v[0]) }}</span>
          </button>
        </div>
        <div class="bo-filters">
          <div class="bo-fsearch">
            <label class="bo-flabel" for="idx-q">Search</label>
            <input id="idx-q" v-model="q" class="bo-in" type="search" placeholder="Request #, workspace, agent, email or domain" />
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="idx-status">Status</label><InfoTip :text="STATUS_TIP" label="What each status means" /></div>
            <select id="idx-status" v-model="status" class="bo-in">
              <option value="all">All statuses</option>
              <option v-for="s in STATUSES" :key="s.id" :value="s.id" :disabled="!statusCounts[s.id] && status !== s.id">{{ s.id }} ({{ statusCounts[s.id] }})</option>
            </select>
          </div>
          <div>
            <div class="bo-flabel bo-thtip"><label for="idx-type">Website type</label><InfoTip text="Solo: one agent. Team: a team site. Office: a brokerage or office site." label="About website types" /></div>
            <select id="idx-type" v-model="type" class="bo-in"><option value="all">All types</option><option>Solo</option><option>Team</option><option>Office</option></select>
          </div>
          <template v-if="showMore">
            <div>
              <div class="bo-flabel bo-thtip"><label for="idx-prod">Add-on</label><InfoTip text="IDX Core: ListaCRM assigns the address. IDX Pro: the agent's own domain and more pages." label="About IDX add-ons" /></div>
              <select id="idx-prod" v-model="product" class="bo-in"><option value="all">Core and Pro</option><option>IDX Core</option><option>IDX Pro</option></select>
            </div>
            <div>
              <label class="bo-flabel" for="idx-sub">Submitted</label>
              <select id="idx-sub" v-model="submitted" class="bo-in"><option value="all">Any time</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select>
            </div>
          </template>
          <div>
            <label class="bo-flabel" for="idx-sort">Sort by</label>
            <select id="idx-sort" v-model="sort" class="bo-in"><option v-for="s in SORTS" :key="s[0]" :value="s[0]">{{ s[1] }}</option></select>
          </div>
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
              <th>Request</th>
              <th :aria-sort="ariaSort('ws')"><button class="bo-sortbtn" @click="headSort('ws')">Workspace<span aria-hidden="true">{{ sort === 'ws' ? ' ↑' : '' }}</span></button></th>
              <th>Website</th>
              <th><span class="bo-thtip">Status <InfoTip :text="STATUS_TIP" label="What each status means" /></span></th>
              <th><span class="bo-thtip">Microsite <InfoTip text="A microsite can be published only when its IDX request is IDX compliant and paid, and its domain's DNS and SSL are verified. The agent publishes it." label="About microsite publishing" /></span></th>
              <th :aria-sort="ariaSort('submitted')"><button class="bo-sortbtn" @click="headSort('submitted')">Submitted<span aria-hidden="true">{{ sort === 'new' ? ' ↓' : sort === 'old' ? ' ↑' : '' }}</span></button></th>
              <th :aria-sort="ariaSort('changed')"><button class="bo-sortbtn" @click="headSort('changed')">Last change<span aria-hidden="true">{{ sort === 'changed' ? ' ↓' : '' }}</span></button></th>
              <th class="bo-act">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in paged" :key="r.id" class="click" tabindex="0" :aria-label="`Open request ${r.id} for ${r.workspace}`" @click="openReq(r)" @keydown.enter.self="openReq(r)">
              <td class="nowrap" style="font-weight: 600">{{ r.id }}</td>
              <td style="min-width: 180px">
                <div style="font-weight: 600">{{ r.workspace }}</div>
                <div class="bo-sub2">{{ r.requester }}</div>
              </td>
              <td style="min-width: 190px">
                <div class="bo-ellipsis" style="max-width: 230px" :title="r.domain">{{ r.domain }}</div>
                <div class="bo-sub2">{{ r.type }} · {{ r.product }}<template v-if="r.agreement"> · {{ r.agreement }}</template></div>
              </td>
              <td class="nowrap"><span class="bo-pill" :class="statusOf(r.status).tone">{{ r.status }}</span></td>
              <td class="nowrap"><span class="bo-pill" :class="site(r).tone" :title="site(r).why">{{ site(r).label }}</span></td>
              <td class="nowrap">{{ fmtDate(r.submitted) }}</td>
              <td class="nowrap">
                <div>{{ fmtDateTime(r.updated) }}</div>
                <div class="bo-sub2">{{ lastEntry(r).by }}</div>
              </td>
              <td class="bo-act" @click.stop>
                <div class="bo-rowflex" style="gap: 8px; justify-content: flex-end; flex-wrap: nowrap">
                  <button class="bo-btn sm" @click="openChange(r)">Change state</button>
                  <button class="bo-btn sm" @click="openReq(r, 'log')">Logs</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!paged.length" class="bo-empty">
          <div style="font-weight: 600; color: var(--bo-text)">No requests match these filters.</div>
          <div style="margin: 4px 0 12px">Try another view, status or search.</div>
          <button v-if="hasFilters" class="bo-btn" @click="clearFilters">Clear filters</button>
          <button v-else class="bo-btn" @click="view = 'all'">Show all requests</button>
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
        <nav v-if="pages > 1" class="pages" aria-label="Request pages">
          <button class="pg" :disabled="page === 1" aria-label="Previous page" @click="page--">‹</button>
          <template v-for="n in pages" :key="n">
            <button v-if="n === 1 || n === pages || Math.abs(n - page) <= 1" class="pg" :class="{ on: page === n }" :aria-current="page === n ? 'page' : undefined" @click="page = n">{{ n }}</button>
            <span v-else-if="n === 2 || n === pages - 1" class="bo-hint">…</span>
          </template>
          <button class="pg" :disabled="page === pages" aria-label="Next page" @click="page++">›</button>
        </nav>
      </div>
    </section>

    <!-- Request panel -->
    <template v-if="cur">
      <div class="bo-scrim" @click="closeReq"></div>
      <aside class="bo-drawer" role="dialog" aria-modal="true" :aria-label="`IDX request ${cur.id}`">
        <div class="bo-drawer-head">
          <div class="bo-between" style="align-items: center">
            <div class="bo-rowflex" style="gap: 10px">
              <h2 class="bo-h2" style="margin: 0">IDX request {{ cur.id }}</h2>
              <span class="bo-pill" :class="statusOf(cur.status).tone">{{ cur.status }}</span>
            </div>
            <button ref="closeBtn" class="bo-iconbtn" aria-label="Close request" @click="closeReq">
              <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
          <div>
            <div style="font-weight: 600">{{ cur.domain }}</div>
            <div class="bo-hint">{{ cur.workspace }} · {{ cur.requester }} · {{ cur.email }}</div>
          </div>
          <div class="bo-rowflex" style="gap: 8px">
            <button class="bo-btn pri" @click="openChange(cur)">Change state</button>
            <button class="bo-btn danger" :disabled="cur.status === 'Rejected'" @click="openReject(cur)">Reject request</button>
          </div>
          <div class="bo-tabs" role="tablist" aria-label="Request sections" style="margin-bottom: -1px">
            <button class="bo-tab" :class="{ on: panelTab === 'details' }" role="tab" :aria-selected="panelTab === 'details'" @click="panelTab = 'details'">Details</button>
            <button class="bo-tab" :class="{ on: panelTab === 'log' }" role="tab" :aria-selected="panelTab === 'log'" @click="panelTab = 'log'">Activity log<span class="n">{{ cur.history.length }}</span></button>
          </div>
        </div>
        <div class="bo-drawer-body">
          <template v-if="panelTab === 'details'">
            <section class="bo-card bo-pad">
              <h3 class="bo-h2" style="font-size: 15px; margin-bottom: 10px">Progress</h3>
              <ol class="bo-vsteps">
                <li v-for="s in FLOW" :key="s" :class="stepState(cur, s)">
                  <span class="dot" aria-hidden="true"></span>
                  <span>{{ s }}</span>
                  <span class="bo-sr">{{ stepState(cur, s) === 'done' ? '(done)' : stepState(cur, s) === 'now' ? '(current)' : '' }}</span>
                </li>
              </ol>
              <div v-if="!FLOW.includes(cur.status)" class="bo-hint" style="margin-top: 8px">Now {{ cur.status }}: {{ statusOf(cur.status).help }}</div>
            </section>
            <section class="bo-card bo-pad">
              <h3 class="bo-h2" style="font-size: 15px; margin-bottom: 6px">Request</h3>
              <div class="bo-kv"><span>Workspace</span><span><button class="bo-link" @click="openWs(cur)">{{ cur.workspace }}</button> <span class="bo-hint" style="font-weight: 400">· {{ cur.plan }}</span></span></div>
              <div class="bo-kv"><span>Requested by</span><span>{{ cur.requester }} <span class="bo-hint" style="font-weight: 400">· {{ cur.email }}</span></span></div>
              <div class="bo-kv"><span>Sponsoring broker</span><span>{{ cur.brokerage }}</span></div>
              <div class="bo-kv"><span>Website</span><span>{{ cur.type }} · {{ cur.product }} · {{ cur.microsite.template }} template</span></div>
              <div class="bo-kv"><span>MLS</span><span>{{ cur.mls }}<template v-if="cur.agreement"> · {{ cur.agreement }}</template></span></div>
              <div class="bo-kv"><span>Submitted</span><span>{{ fmtDateTime(cur.history[0].at) }}</span></div>
              <div class="bo-kv"><span>Last change</span><span>{{ fmtDateTime(cur.updated) }} <span class="bo-hint" style="font-weight: 400">· {{ lastEntry(cur).by }}</span></span></div>
            </section>
            <section class="bo-card bo-pad">
              <h3 class="bo-h2 bo-thtip" style="font-size: 15px; margin-bottom: 6px">Microsite <InfoTip text="Published only when the IDX request is IDX compliant and paid, and the domain's DNS and SSL are verified. The agent publishes it from Site Builder." label="About microsite publishing" /></h3>
              <div class="bo-kv"><span>Paid</span><span>{{ isPaid(cur) ? 'Yes' : 'No' }}</span></div>
              <div class="bo-kv"><span>Domain</span><span>{{ cur.domain }} <span class="bo-hint" style="font-weight: 400">· {{ cur.customDomain ? cur.microsite.domainState : 'Assigned by ListaCRM' }}</span></span></div>
              <div class="bo-kv"><span>Microsite</span><span><span class="bo-pill" :class="site(cur).tone">{{ site(cur).label }}</span> <span class="bo-hint" style="font-weight: 400">{{ site(cur).why }}</span></span></div>
            </section>
          </template>

          <section v-else class="bo-card bo-pad" aria-label="Activity log">
            <div class="bo-hint" style="margin-bottom: 8px">State changes and notes for {{ cur.requester }}'s request, newest first.</div>
            <div class="bo-tl">
              <div v-for="(h, n) in [...cur.history].reverse()" :key="n" class="bo-tl-item">
                <span class="bo-tl-dot" :class="histTone(h)"></span>
                <span style="flex: 1">
                  <strong>{{ histTitle(h) }}</strong>
                  <span class="bo-rowflex" style="gap: 6px; margin: 4px 0">
                    <template v-if="h.from"><span class="bo-pill" :class="statusOf(h.from).tone">{{ h.from }}</span><span aria-label="to">→</span></template>
                    <span class="bo-pill" :class="statusOf(h.to).tone">{{ h.to }}</span>
                  </span>
                  <span v-if="h.note" style="display: block">{{ h.kind === 'rejected' ? 'Reason: ' : '' }}{{ h.note }}</span>
                  <span class="bo-hint" style="display: block">Changed by {{ h.by }} · {{ fmtDateTime(h.at) }}</span>
                </span>
              </div>
            </div>
          </section>
        </div>
      </aside>
    </template>

    <BoDialog v-if="dlg === 'change'" :title="`Change state of ${form.r.id}`" :description="`${form.r.workspace} · ${form.r.domain}. You can move the request to any status. The note is saved in its activity log.`" @close="dlg = null">
      <div class="bo-stack">
        <div class="bo-kv" style="border: 0; padding: 0"><span>Current status</span><span><span class="bo-pill" :class="statusOf(form.r.status).tone">{{ form.r.status }}</span> <span class="bo-hint" style="font-weight: 400">· since {{ fmtDate(form.r.updated) }}</span></span></div>
        <div>
          <label class="bo-flabel" for="d-to">New state *</label>
          <select id="d-to" v-model="form.to" class="bo-in" :class="{ err: tried && errors.to }">
            <option value="" disabled>Choose a status</option>
            <option v-for="s in STATUSES.filter(x => x.id !== 'Rejected')" :key="s.id" :value="s.id" :disabled="s.id === form.r.status">{{ s.id }}{{ s.id === nextOf(form.r) ? ' (next step)' : '' }}{{ s.id === form.r.status ? ' (current)' : '' }}</option>
          </select>
          <div v-if="tried && errors.to" class="bo-err">{{ errors.to }}</div>
          <div v-else-if="form.to" class="bo-hint" style="margin-top: 4px">{{ statusOf(form.to).help }}</div>
        </div>
        <div>
          <label class="bo-flabel" for="d-note">Note *</label>
          <textarea id="d-note" v-model="form.note" class="bo-in" :class="{ err: tried && errors.note }" placeholder="Why is the status changing?"></textarea>
          <div v-if="tried && errors.note" class="bo-err">{{ errors.note }}</div>
        </div>
      </div>
      <template #footer>
        <button class="bo-btn" @click="dlg = null">Cancel</button>
        <button class="bo-btn danger" :disabled="form.r.status === 'Rejected'" @click="openReject(form.r)">Reject request</button>
        <button class="bo-btn pri" @click="submit">Save change</button>
      </template>
    </BoDialog>

    <BoDialog v-if="dlg === 'reject'" destructive :title="`Reject request ${form.r.id}?`" :description="`${form.r.workspace} · ${form.r.domain}. The request closes as Rejected. You can undo right after, or change its state later.`" @close="dlg = null">
      <div>
        <label class="bo-flabel" for="d-rr">Reason *</label>
        <textarea id="d-rr" v-model="form.reason" class="bo-in" :class="{ err: tried && errors.reason }" placeholder="Why is the request rejected? It is saved in the activity log."></textarea>
        <div v-if="tried && errors.reason" class="bo-err">{{ errors.reason }}</div>
      </div>
      <template #footer>
        <button class="bo-btn" @click="dlg = null">Keep request</button>
        <button class="bo-btn destructive" @click="submit">Reject request</button>
      </template>
    </BoDialog>

    <div class="bo-toastwrap" aria-live="polite">
      <div v-if="toast" class="bo-toast"><strong>{{ toast.title }}</strong><span>{{ toast.msg }}</span><button v-if="toast.undo" class="bo-link" style="margin-left: 4px" @click="runUndo">Undo</button><button class="bo-iconbtn sm" aria-label="Dismiss" @click="toast = null">×</button></div>
    </div>
  </div>
</template>
