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
import DateRangeFilter from '../components/DateRangeFilter.vue'
import { inRange } from '../utils/dateRange'
import { downloadMlsGridCsv } from '../data/mlsGrid'
import { STATUSES, FLOW, CLOSED, ACKNOWLEDGEMENTS, statusOf, isOpen, isPaid, siteState, TODAY } from '../data/idx'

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
const VIEWS = [['all', 'All', 'Every request.'], ['open', 'Open', 'Requests that are not Published, Rejected or Revoked.'], ['live', 'Published', 'IDX compliant and paid.'], ['closed', 'Rejected and revoked', 'Closed requests.']]
const view = ref(VIEWS.some(v => v[0] === route.query.view) ? route.query.view : 'open')
watch(view, v => router.replace({ query: { ...route.query, view: v } }))
const inView = (r, v) => (v === 'open' ? isOpen(r) : v === 'live' ? isPaid(r) : v === 'closed' ? CLOSED.includes(r.status) : true)
const viewCount = v => all.value.filter(r => inView(r, v)).length
const pickView = v => { clearFilters(); view.value = v; scrollQueue() }
const pickStatus = s => { clearFilters(); view.value = 'all'; status.value = s; scrollQueue() }
const scrollQueue = () => nextTick(() => document.getElementById('idx-queue')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))

const q = ref(typeof route.query.q === 'string' ? route.query.q : ''), status = ref('all'), type = ref('all'), product = ref('all'), submitted = ref('all'), subFrom = ref(''), subTo = ref(''), showMore = ref(false)
const SUBMITTED = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['custom', 'Custom range']]
const moreCount = computed(() => [product, submitted].filter(x => x.value !== 'all').length)
const hasFilters = computed(() => !!q.value || [status, type, product, submitted].some(x => x.value !== 'all'))
const clearFilters = () => { q.value = subFrom.value = subTo.value = ''; status.value = type.value = product.value = submitted.value = 'all' }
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
    if (!inRange(r.submitted, submitted.value, subFrom.value, subTo.value, TODAY)) return false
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
// The automatic line the live log writes under each entry, then the note Ops typed
const histLine = (r, h) => h.kind === 'submitted' ? `IDX request ${r.id} filed by ${h.by} for ${r.domain}.` : `IDX request ${r.id} for ${r.domain} moved from ${h.from} to ${h.to}.`
const histTitle = h => h.kind === 'submitted' ? 'IDX request submitted' : h.kind === 'rejected' ? 'IDX request rejected' : h.kind === 'undo' ? 'Change undone' : 'IDX request status changed'
const histTone = h => h.kind === 'rejected' ? 'bad' : h.to === 'Published' ? 'ok' : h.kind === 'undo' ? 'warn' : 'info'
// The request panel shows the submitted form exactly as the live Backoffice does. Rows marked copy are the values
// Ops type into the MLS Grid license request, so each has its own copy button.
const dt = v => (v ? fmtDateTime(v) : '—')
const formSections = r => {
  const { agent: a, broker: b, license: l, publish: p } = r.form
  return [
    { id: 'license', title: 'License health', rows: [
      ['Detailed status', r.status], ['Status ID', l.statusId, true], ['Last verified', dt(l.lastVerified)], ['Stale since', l.staleSince ? dt(l.staleSince) : 'Up to date'],
      ['Flagged at', l.flaggedAt ? dt(l.flaggedAt) : 'Not flagged'], ['Last synced', dt(l.lastSynced)], ['Admin approved', dt(l.adminApproved)],
      ['Requested for', l.requestedFor], ['Submitted', fmtDate(r.submitted)], ['License ID', l.licenseId ?? '—', true]] },
    { id: 'agent', title: 'Agent information', rows: [
      ['Agent name', a.name, false, true], ['Agent email', a.email, false, true], ['Agent MLS member ID', a.mlsId, true, true], ['Agent phone', a.phone, true],
      ['Country', a.country], ['State', a.state], ['MLS association', a.association], ['Contact for corrections', a.corrections]] },
    { id: 'broker', title: 'Broker information', rows: [
      ['Broker name', b.name, false, true], ['Broker email', b.email, false, true], ['Broker phone', b.phone, true], ['Brokerage', b.brokerage, false, true],
      ['Broker Stellar participant ID', b.participantId, true, true], ['Brokerage office address', b.address], ['Country', b.country]] },
    { id: 'publish', title: 'Publish readiness', rows: [
      ['Domain', r.domain, false, true], ['DNS verified', dt(p.dnsVerified)], ['SSL issued', dt(p.sslIssued)]] }
  ]
}
const copied = ref('')
let ct
const copyValue = async (label, value) => {
  try { await navigator.clipboard.writeText(String(value)); copied.value = label; clearTimeout(ct); ct = setTimeout(() => (copied.value = ''), 1500) }
  catch { flash('Could not copy', 'Your browser blocked the clipboard. Select the text and copy it instead.') }
}
const csvDone = n => flash('CSV downloaded', `${n} ${n === 1 ? 'request' : 'requests'} in the MLS Grid upload format.`)
// Export for MLS Grid: the CSV downloads right away, like the other Backoffice exports
const exportCsv = list => { downloadMlsGridCsv(list); csvDone(list.length) }
const exportOne = r => exportCsv([r])

/* ---------- Select requests for the MLS Grid CSV ---------- */
const selected = ref([])
const selSet = computed(() => new Set(selected.value))
const pageAll = computed(() => paged.value.length > 0 && paged.value.every(r => selSet.value.has(r.id)))
const pageSome = computed(() => paged.value.some(r => selSet.value.has(r.id)) && !pageAll.value)
const togglePage = () => { const ids = paged.value.map(r => r.id); selected.value = pageAll.value ? selected.value.filter(id => !ids.includes(id)) : [...new Set([...selected.value, ...ids])] }
const toggleSel = id => { selected.value = selSet.value.has(id) ? selected.value.filter(x => x !== id) : [...selected.value, id] }
const clearSelection = () => { selected.value = [] }
const hiddenSelected = computed(() => selected.value.filter(id => !filtered.value.some(r => r.id === id)).length)
const exportSelected = () => exportCsv(selected.value.map(id => idx.byId(id)).filter(Boolean))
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
        <div class="bo-between">
          <div>
            <h2 id="idx-q-h" class="bo-h2">Request queue <span class="bo-hint" style="font-weight: 400">· {{ filtered.length }} of {{ inViewList.length }}</span></h2>
            <div class="bo-hint">{{ VIEWS.find(v => v[0] === view)[2] }} Select a row to open the request, or tick requests to export them for MLS Grid.</div>
          </div>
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
            <DateRangeFilter id="idx-sub" v-model:when="submitted" v-model:from="subFrom" v-model:to="subTo" label="Submitted" all-label="Any time" :presets="SUBMITTED" :max="TODAY" />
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
        <div v-if="selected.length" class="bo-bulk" role="region" aria-label="Selected requests">
          <strong>{{ selected.length }} selected</strong>
          <span v-if="hiddenSelected" style="color: #c3cde0; font-size: 13px">({{ hiddenSelected }} hidden by filters)</span>
          <span style="flex: 1"></span>
          <button class="bo-btn" title="Download the selected requests as a CSV in MLS Grid's bulk upload format" @click="exportSelected">Export for MLS Grid</button>
          <button class="bo-btn" @click="clearSelection">Clear</button>
        </div>
      </div>

      <div class="bo-tablewrap">
        <table class="bo-table roomy dense">
          <thead>
            <tr>
              <th class="cb"><input type="checkbox" class="bo-cb" :checked="pageAll" :indeterminate.prop="pageSome" :disabled="!paged.length" aria-label="Select all requests on this page" @change="togglePage" /></th>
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
            <tr v-for="r in paged" :key="r.id" class="click" :class="{ sel: selSet.has(r.id) }" tabindex="0" :aria-label="`Open request ${r.id} for ${r.workspace}`" @click="openReq(r)" @keydown.enter.self="openReq(r)">
              <td class="cb" @click.stop><input type="checkbox" class="bo-cb" :checked="selSet.has(r.id)" :aria-label="`Select request ${r.id}`" @change="toggleSel(r.id)" /></td>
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
          <div class="bo-between" style="align-items: flex-start">
            <div style="min-width: 0">
              <h2 class="bo-h2" style="margin: 0">{{ cur.requester }}</h2>
              <div class="bo-hint">{{ cur.workspace }} · {{ cur.domain }}</div>
            </div>
            <button ref="closeBtn" class="bo-iconbtn" aria-label="Close request" @click="closeReq">
              <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
          <div class="bo-rowflex" style="gap: 6px">
            <span class="bo-pill" :class="statusOf(cur.status).tone">{{ cur.status }}</span>
            <span class="bo-pill neutral">{{ cur.type }}</span>
            <span class="bo-pill info">{{ cur.product }}</span>
            <span v-if="cur.agreement" class="bo-pill neutral">{{ cur.agreement }}</span>
          </div>
          <div class="bo-tabs" role="tablist" aria-label="Request sections" style="margin-bottom: -1px">
            <button class="bo-tab" :class="{ on: panelTab === 'details' }" role="tab" :aria-selected="panelTab === 'details'" @click="panelTab = 'details'">Details</button>
            <button class="bo-tab" :class="{ on: panelTab === 'log' }" role="tab" :aria-selected="panelTab === 'log'" @click="panelTab = 'log'">Activity log<span class="n">{{ cur.history.length }}</span></button>
          </div>
        </div>
        <div class="bo-drawer-body">
          <template v-if="panelTab === 'details'">
            <section v-for="sec in formSections(cur)" :key="sec.id" class="bo-card bo-pad" :aria-labelledby="`idx-sec-${sec.id}`">
              <h3 :id="`idx-sec-${sec.id}`" class="bo-h2" style="font-size: 15px; margin-bottom: 6px">{{ sec.title }}</h3>
              <div v-for="[k, v, mono, copy] in sec.rows" :key="k" class="bo-kv">
                <span>{{ k }}</span>
                <span v-if="copy && v" class="bo-copyval">
                  <span :class="{ 'bo-mono': mono }">{{ v }}</span>
                  <button class="bo-copybtn" :class="{ done: copied === k }" :aria-label="copied === k ? `${k} copied` : `Copy ${k}`" :title="copied === k ? 'Copied' : `Copy ${k}`" @click="copyValue(k, v)">
                    <svg v-if="copied === k" class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>
                    <svg v-else class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>
                  </button>
                </span>
                <span v-else :class="{ 'bo-mono': mono }">{{ v }}</span>
              </div>
            </section>
            <div class="bo-sr" aria-live="polite">{{ copied ? `${copied} copied` : '' }}</div>
            <section class="bo-card bo-pad" aria-labelledby="idx-sec-ack">
              <h3 id="idx-sec-ack" class="bo-h2" style="font-size: 15px; margin-bottom: 8px">Acknowledgements</h3>
              <ul class="bo-acks">
                <li v-for="t in ACKNOWLEDGEMENTS" :key="t"><svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 5 5 9-10" /></svg>{{ t }}</li>
              </ul>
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
                  <span class="bo-hint" style="display: block">{{ histLine(cur, h) }}</span>
                  <span v-if="h.note" class="bo-lognote"><strong>{{ h.kind === 'rejected' ? 'Reason' : 'Note' }}</strong>{{ h.note }}</span>
                  <span class="bo-hint" style="display: block">Changed by {{ h.by }} · {{ fmtDateTime(h.at) }}</span>
                </span>
              </div>
            </div>
          </section>
        </div>
        <div class="bo-drawer-foot">
          <span class="bo-hint">Updated {{ fmtDateTime(cur.updated) }}</span>
          <div class="bo-rowflex" style="gap: 8px">
            <button class="bo-btn" title="Download this request as a CSV in MLS Grid's bulk upload format" @click="exportOne(cur)">Export CSV</button>
            <button class="bo-btn pri" @click="openWs(cur)">View customer</button>
          </div>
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
