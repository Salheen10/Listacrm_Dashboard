<script setup>
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStore } from '../store'
import { buildOverview, PERIODS, customPeriod, DATA_TODAY } from '../data/overview'
import { PLANS, planById } from '../data/catalog'
import { money, usd, fmtDate } from '../utils/format'
import InfoTip from '../components/InfoTip.vue'
import DateRangeFilter from '../components/DateRangeFilter.vue'
import { inRange } from '../utils/dateRange'
import {
  INVOICES, INVOICE_STATUSES, INVOICE_TYPES, INTERVAL_SHORT, TODAY, statusTone, statusHelp, typeHelp, invoiceTimeline,
  CANCEL_REASONS, CHURN_SPLIT, REACTIVATIONS, COHORTS
} from '../data/financials'
import { downloadInvoicePdf, downloadInvoiceListPdf, downloadInvoicesXlsx } from '../data/invoiceExports'

const store = useAppStore()
const route = useRoute()
const router = useRouter()

/* ---------- Page filters ---------- */
const period = ref('d30'), pFrom = ref(''), pTo = ref('')
// Period: a preset or a custom range picked in the calendar
const PERIOD_OPTS = Object.entries(PERIODS).map(([id, p]) => [id, p.label])
const pd = computed(() => (period.value === 'custom' ? customPeriod(pFrom.value, pTo.value) || PERIODS.d30 : PERIODS[period.value]))
const freshness = ref('10m ago')
const PERIOD_SHORT = { mtd: 'MTD', d30: '30D', d90: '90D', ytd: 'YTD' }
const data = computed(() => buildOverview({ plan: store.filters.plan, type: 'all', period: pd.value }))
const pdShort = computed(() => (pd.value.id === 'custom' ? `${pd.value.days}D` : PERIOD_SHORT[period.value] || '30D'))
const reactivations = computed(() => (pd.value.id === 'custom' ? Math.max(0, Math.round(REACTIVATIONS.d30 * pd.value.f)) : REACTIVATIONS[period.value]))
const kpis = computed(() => ['mrr', 'arr', 'arpu', 'ltv', 'gross'].map(id => {
  const k = data.value.kpis.find(x => x.id === id)
  return id === 'gross' ? { ...k, label: `Gross revenue · ${pdShort.value}` } : k
}))
const resetPage = () => { store.filters.plan = 'all'; period.value = 'd30'; pFrom.value = pTo.value = ''; clearFilters() }

/* ---------- Tabs ---------- */
const TABS = [['revenue', 'Revenue & MRR'], ['invoices', 'Invoices'], ['churn', 'Churn & retention']]
const tab = ref(TABS.some(t => t[0] === route.query.tab) ? route.query.tab : 'revenue')
watch(tab, t => router.replace({ query: { ...route.query, tab: t } }))
const onTabKey = (e, i) => {
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!d) return
  const next = TABS[(i + d + TABS.length) % TABS.length][0]
  tab.value = next
  nextTick(() => document.getElementById(`fin-tab-${next}`)?.focus())
}

/* ---------- Revenue & MRR ---------- */
const months = computed(() => data.value.months)
const month = ref(11)
const sel = computed(() => months.value[month.value])
const niceMax = v => { if (!v) return 1; const s = 10 ** Math.floor(Math.log10(v)); return Math.ceil(v / (s / 2)) * (s / 2) }
const area = computed(() => {
  const max = niceMax(Math.max(...months.value.map(m => m.total)) * 1.08)
  const pts = months.value.map((m, i) => [((i + 0.5) / 12) * 100, 100 - (m.total / max) * 100])
  return {
    max, pts,
    line: pts.map(p => p.map(n => n.toFixed(2)).join(',')).join(' '),
    fill: `${pts[0][0]},100 ${pts.map(p => p.map(n => n.toFixed(2)).join(',')).join(' ')} ${pts[pts.length - 1][0]},100`,
    ticks: [0, 0.25, 0.5, 0.75, 1].map(f => ({ y: 100 - f * 100, label: f ? '$' + Math.round(max * f / 1000) + 'k' : '$0' }))
  }
})
const signed = v => (v >= 0 ? '+' : '−') + money(Math.abs(v))
const planMix = computed(() => {
  const rows = data.value.rows, M = rows.reduce((x, r) => x + r.mrr, 0)
  let acc = 0
  const stops = rows.map(r => { const s = `${r.plan.color} ${(acc / M * 100).toFixed(2)}% ${((acc + r.mrr) / M * 100).toFixed(2)}%`; acc += r.mrr; return s })
  return { M, rows: rows.map(r => ({ name: r.plan.id, color: r.plan.color, t: r.t, mrr: r.mrr, pct: M ? (r.mrr / M * 100).toFixed(1) + '%' : '—' })), donut: M ? `conic-gradient(${stops.join(', ')})` : '#e9edf4' }
})
// Same chart colors as the Executive Overview (Figma color/chart/* variables).
const MOVE_KEYS = [['n', 'New', '#1a66f0'], ['e', 'Expansion', '#8db8ff'], ['c', 'Contraction', '#f2b46a'], ['h', 'Churn', '#b3430b']]
const moveMax = computed(() => Math.max(...months.value.map(m => m.n + m.e + m.c + m.h)) || 1)

/* ---------- Churn & retention ---------- */
// Months of MRR movement in each period (MTD and 30 days use the latest month; YTD is Jan–Oct 2026)
const WINDOW_MONTHS = { mtd: 1, d30: 1, d90: 3, ytd: 10 }
const churn = computed(() => {
  const ms = months.value
  const rows = ms.map((m, i) => {
    const prev = i ? ms[i - 1].total : m.total - m.net
    return { label: m.short, full: m.label, gross: (m.c + m.h) / prev * 100, net: (m.c + m.h - m.e) / prev * 100 }
  })
  const max = Math.max(...rows.map(r => Math.max(Math.abs(r.gross), Math.abs(r.net)))) || 1
  // Every churn and retention card uses the same window: the period picked at the top of the page.
  // Revenue figures sum the monthly movements in that window over MRR at the window's start.
  const n = pd.value.id === 'custom' ? Math.min(10, Math.max(1, Math.round(pd.value.days / 30))) : WINDOW_MONTHS[period.value], win = ms.slice(-n)
  const start = ms.length > n ? ms[ms.length - n - 1].total : win[0].total - win[0].net
  const sum = k => win.reduce((x, m) => x + m[k], 0)
  const lost = sum('c') + sum('h'), exp = sum('e')
  const w = {
    months: win.length === 1 ? win[0].label : `${win[0].label} – ${win[win.length - 1].label}`,
    gross: lost / start * 100, net: (lost - exp) / start * 100,
    grr: (start - lost) / start * 100, nrr: (start + exp - lost) / start * 100
  }
  return { rows, max, w, logo: data.value.kpis.find(k => k.id === 'churn') }
})
const churnMonth = ref(11)
const reasonsTotal = CANCEL_REASONS.reduce((x, r) => x + r.n, 0)
// Solid blue cells, lighter as retention drops (real Backoffice style)
const heat = v => `rgba(26, 102, 240, ${Math.max(0.55, Math.min(0.92, 0.55 + (v - 78) / 22 * 0.37)).toFixed(2)})`

/* ---------- Invoices ---------- */
const q = ref('')
const status = ref('all')
const type = ref('all')
const interval = ref('all')
const issued = ref('all'), from = ref(''), to = ref('')
const sortKey = ref('issued')
const sortDir = ref('desc')
const pageSize = ref(10)
const page = ref(1)
const selected = ref([])

const matchesBase = i => {
  if (store.filters.plan !== 'all' && i.plan !== store.filters.plan) return false
  if (type.value !== 'all' && i.type !== type.value) return false
  if (interval.value !== 'all' && i.interval !== interval.value) return false
  if (!inRange(i.issued, issued.value, from.value, to.value, DATA_TODAY)) return false
  const s = q.value.trim().toLowerCase()
  if (s && ![i.id, i.workspace, i.wsId, i.admin, i.email].some(v => v.toLowerCase().includes(s))) return false
  return true
}
const base = computed(() => INVOICES.filter(matchesBase))
const statusCounts = computed(() => Object.fromEntries(INVOICE_STATUSES.map(s => [s.id, base.value.filter(i => i.status === s.id).length])))
const filtered = computed(() => {
  const list = base.value.filter(i => status.value === 'all' || i.status === status.value)
  const k = sortKey.value, d = sortDir.value === 'asc' ? 1 : -1
  return [...list].sort((a, b) => (a[k] < b[k] ? -d : a[k] > b[k] ? d : 0))
})
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
watch([q, status, type, interval, issued, from, to, pageSize, () => store.filters.plan], () => { page.value = 1 })
const totals = computed(() => filtered.value.reduce((t, i) => ({ total: t.total + i.total, due: t.due + i.amountDue, overdue: t.overdue + (i.overdue ? 1 : 0) }), { total: 0, due: 0, overdue: 0 }))
const hasFilters = computed(() => q.value || status.value !== 'all' || type.value !== 'all' || interval.value !== 'all' || issued.value !== 'all')
function clearFilters() { q.value = ''; status.value = 'all'; type.value = 'all'; interval.value = 'all'; issued.value = 'all'; from.value = ''; to.value = '' }

const sortBy = k => {
  if (sortKey.value === k) sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  else { sortKey.value = k; sortDir.value = k === 'total' ? 'desc' : 'desc' }
}
const ariaSort = k => (sortKey.value === k ? (sortDir.value === 'asc' ? 'ascending' : 'descending') : 'none')

const selSet = computed(() => new Set(selected.value))
const pageAll = computed(() => paged.value.length > 0 && paged.value.every(i => selSet.value.has(i.id)))
const pageSome = computed(() => paged.value.some(i => selSet.value.has(i.id)) && !pageAll.value)
const togglePage = () => {
  const ids = paged.value.map(i => i.id)
  selected.value = pageAll.value ? selected.value.filter(id => !ids.includes(id)) : [...new Set([...selected.value, ...ids])]
}
const toggle = id => { selected.value = selSet.value.has(id) ? selected.value.filter(x => x !== id) : [...selected.value, id] }
const selectAllMatching = () => { selected.value = filtered.value.map(i => i.id) }
const clearSelection = () => { selected.value = [] }
const selectedInvoices = computed(() => INVOICES.filter(i => selSet.value.has(i.id)))
const hiddenSelected = computed(() => selectedInvoices.value.filter(i => !filtered.value.includes(i)).length)

/* ---------- Exports ---------- */
const menuOpen = ref(false)
const toast = ref('')
let toastTimer
const say = msg => { toast.value = msg; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast.value = ''), 4000) }
const scope = computed(() => (selected.value.length ? { list: selectedInvoices.value, label: `${selected.value.length} selected` } : { list: filtered.value, label: hasFilters.value || store.filters.plan !== 'all' ? `${filtered.value.length} filtered` : `all ${filtered.value.length}` }))
const exportAs = kind => {
  menuOpen.value = false
  const { list, label } = scope.value
  if (!list.length) return say('Nothing to export. Adjust the filters or select invoices.')
  const scopeText = selected.value.length ? 'Selected invoices' : hasFilters.value || store.filters.plan !== 'all' ? 'Filtered invoices' : 'All invoices'
  if (kind === 'xlsx') downloadInvoicesXlsx(list)
  if (kind === 'pdf-list') downloadInvoiceListPdf(list, scopeText)
  if (kind === 'pdf-docs') downloadInvoicePdf(list)
  const what = { xlsx: 'an Excel workbook', 'pdf-list': 'a PDF list', 'pdf-docs': list.length === 1 ? 'a PDF invoice' : 'one PDF with an invoice per page' }[kind]
  say(`Downloaded ${label} invoice${list.length === 1 ? '' : 's'} as ${what}.`)
}
const downloadOne = i => { downloadInvoicePdf(i); say(`Downloaded ${i.id}.pdf`) }
// Row actions: two actions, so two buttons — View opens the invoice drawer, the download button saves the invoice PDF.
const onDocClick = e => { if (!e.target.closest('.bo-menuwrap')) menuOpen.value = false }

/* ---------- Invoice drawer ---------- */
const active = ref(null)
const closeBtn = ref(null)
let lastFocus = null
const openInvoice = i => { lastFocus = document.activeElement; active.value = i; nextTick(() => closeBtn.value?.focus()) }
const closeInvoice = () => { active.value = null; nextTick(() => lastFocus?.focus?.()) }
const onKey = e => { if (e.key === 'Escape') { if (active.value) closeInvoice(); menuOpen.value = false } }
onMounted(() => { document.addEventListener('click', onDocClick); document.addEventListener('keydown', onKey) })
onBeforeUnmount(() => { document.removeEventListener('click', onDocClick); document.removeEventListener('keydown', onKey) })

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
const statusNote = i => ({
  Paid: `Paid ${fmtDate(i.paidAt).replace(', 2026', '')}`,
  Open: `Due in ${daysBetween(TODAY, i.due)} days`,
  Failed: i.nextRetry ? `Retry ${fmtDate(i.nextRetry).replace(', 2026', '')}` : `${i.attempts.length} attempts failed`,
  Void: 'Not owed'
}[i.status])
const addonsShort = i => (i.addons.length ? i.addons.slice(0, 2) : [])
const planColor = id => planById(id)?.color
const STATUS_TIP = [
  'Paid · settled',
  'Open · finalized, not yet due',
  'Failed · card charge failed; retries run during the grace period',
  'Void · canceled, not owed'
].join('\n')
</script>

<template>
  <div class="bo-page">
    <!-- Header -->
    <div class="bo-between" style="align-items: flex-end">
      <div style="flex: 1 1 300px">
        <h1 class="bo-h1">Financials</h1>
        <div class="bo-sub">Recurring revenue, invoices, retention and churn · <strong style="color: var(--bo-text)">{{ data.period.range }}</strong></div>
      </div>
      <div class="bo-rowflex" style="align-items: flex-end">
        <div style="width: 150px">
          <label class="bo-flabel" for="fin-plan">Plan</label>
          <select id="fin-plan" v-model="store.filters.plan" class="bo-in">
            <option value="all">All plans</option>
            <option v-for="p in PLANS" :key="p.id" :value="p.id">{{ p.id }}</option>
          </select>
        </div>
        <DateRangeFilter id="fin-period" v-model:when="period" v-model:from="pFrom" v-model:to="pTo" label="Period" :allow-all="false" :presets="PERIOD_OPTS" :max="DATA_TODAY" width="250px" />
        <button class="bo-btn" @click="resetPage">Reset</button>
        <button class="bo-btn pri" :title="`Data updated ${freshness}. Click to refresh.`" @click="freshness = 'just now'">
          <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2 6M20 4v7h-7" /></svg>
          Updated {{ freshness }}
        </button>
      </div>
    </div>

    <!-- KPIs -->
    <section class="bo-grid-5" aria-label="Revenue KPIs">
      <div v-for="(k, n) in kpis" :key="k.id" class="bo-card bo-kpi">
        <div class="bo-kpi-head">
          <div class="bo-kpi-label">{{ k.label }}</div>
          <InfoTip :text="k.id === 'gross' ? `${k.help} Period: ${pd.label}.` : k.help" :label="`How ${k.label} is calculated`" align="right" />
        </div>
        <div class="bo-kpi-body">
          <div style="min-width: 0">
            <div class="bo-kpi-value">{{ k.value }}</div>
            <div class="bo-delta" :class="k.delta.tone">{{ k.delta.text }}</div>
            <div class="bo-hint">{{ k.sub }}</div>
          </div>
          <svg class="bo-spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
            <polygon :points="`0,40 ${k.points} 100,40`" :fill="k.color" opacity="0.14" />
            <polyline :points="k.points" fill="none" :stroke="k.color" stroke-width="2" vector-effect="non-scaling-stroke" />
          </svg>
        </div>
      </div>
    </section>

    <!-- Tabs -->
    <div class="bo-tabs" role="tablist" aria-label="Financials sections">
      <button
        v-for="([id, label], i) in TABS" :id="`fin-tab-${id}`" :key="id" class="bo-tab" :class="{ on: tab === id }" role="tab"
        :aria-selected="tab === id" :aria-controls="`fin-panel-${id}`" :tabindex="tab === id ? 0 : -1"
        @click="tab = id" @keydown="onTabKey($event, i)"
      >
        {{ label }}<span v-if="id === 'invoices'" class="n">{{ base.length }}</span>
      </button>
    </div>

    <!-- ================= Revenue & MRR ================= -->
    <div v-if="tab === 'revenue'" id="fin-panel-revenue" role="tabpanel" aria-labelledby="fin-tab-revenue" class="bo-stack" style="gap: 16px">
      <div class="bo-split">
        <section class="bo-card bo-pad bo-stack bo-col-main">
          <div class="bo-between">
            <div>
              <h2 class="bo-h2 bo-thtip">MRR over time <InfoTip text="Month-end MRR for the last 12 months: base plans, active add-ons and extra seats, monthly-normalized. Select a month for the figure." label="About MRR over time" /></h2>
              <div class="bo-hint">12-month history · {{ store.filters.plan === 'all' ? 'all plans' : store.filters.plan }}</div>
            </div>
            <div class="bo-readout" style="grid-template-columns: repeat(2, minmax(110px, auto))">
              <div><span class="bo-hint">{{ sel.label }} · MRR</span><strong>{{ money(sel.total) }}</strong></div>
              <div><span class="bo-hint">Net change</span><strong>{{ signed(sel.net) }}</strong></div>
            </div>
          </div>
          <div>
            <div style="position: relative; height: 200px; margin-left: 44px">
              <div v-for="t in area.ticks" :key="t.label" :style="{ position: 'absolute', left: '-44px', right: 0, top: t.y + '%', borderTop: '1px solid #edf0f5' }">
                <span class="bo-hint" style="position: absolute; left: 0; top: -8px; font-size: 11px">{{ t.label }}</span>
              </div>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position: absolute; inset: 0; width: 100%; height: 100%" aria-hidden="true">
                <defs><linearGradient id="fin-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1a66f0" stop-opacity="0.22" /><stop offset="1" stop-color="#1a66f0" stop-opacity="0.02" /></linearGradient></defs>
                <polygon :points="area.fill" fill="url(#fin-area)" />
                <polyline :points="area.line" fill="none" stroke="#1a66f0" stroke-width="2.2" vector-effect="non-scaling-stroke" />
              </svg>
              <div :style="{ position: 'absolute', width: '10px', height: '10px', borderRadius: '50%', background: '#1a66f0', border: '2px solid #fff', boxShadow: '0 0 0 1px #1a66f0', left: `calc(${area.pts[month][0]}% - 5px)`, top: `calc(${area.pts[month][1]}% - 5px)`, pointerEvents: 'none' }"></div>
              <div class="bo-area-cols" style="inset: 0">
                <button v-for="(m, i) in months" :key="m.label" :class="{ on: month === i }" :aria-pressed="month === i" :aria-label="`${m.label}, MRR ${money(m.total)}`" @click="month = i" @mouseenter="month = i"></button>
              </div>
            </div>
            <div class="bo-axis" style="margin-top: 6px"><span v-for="(m, i) in months" :key="m.label" :class="{ on: month === i }">{{ m.short }}</span></div>
          </div>
        </section>

        <section class="bo-card bo-pad bo-stack bo-col-side" style="flex-basis: 380px">
          <div>
            <h2 class="bo-h2 bo-thtip">Revenue by plan <InfoTip text="Each plan’s share of current MRR, including its add-ons and extra seats." label="About revenue by plan" align="right" /></h2>
            <div class="bo-hint">Current MRR contribution</div>
          </div>
          <div style="display: flex; justify-content: center">
            <div class="bo-donut" :style="{ background: planMix.donut }" role="img" :aria-label="`MRR by plan, total ${money(planMix.M)}`">
              <div class="bo-donut-hole">
                <div style="font-size: 17px; font-weight: 700; line-height: 1.2">{{ money(planMix.M) }}</div>
                <div class="bo-hint">MRR</div>
              </div>
            </div>
          </div>
          <table class="bo-table compact">
            <thead><tr><th>Plan</th><th class="bo-num">Workspaces</th><th class="bo-num">MRR</th><th class="bo-num">Share</th></tr></thead>
            <tbody>
              <tr v-for="r in planMix.rows" :key="r.name">
                <td class="nowrap" style="font-weight: 600"><i class="bo-dot" :style="{ background: r.color }"></i>{{ r.name }}</td>
                <td class="bo-num">{{ r.t }}</td>
                <td class="bo-num nowrap">{{ money(r.mrr) }}</td>
                <td class="bo-num">{{ r.pct }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <section class="bo-card bo-pad bo-stack">
        <div class="bo-between">
          <div>
            <h2 class="bo-h2 bo-thtip">MRR movement <InfoTip text="What changed MRR each month: new subscriptions and expansion (upgrades, seats, add-ons) add to it; contraction (downgrades, removed seats or add-ons) and churn (cancellations) reduce it." label="About MRR movement" /></h2>
            <div class="bo-hint">New + expansion − contraction − churn, per month</div>
          </div>
          <div class="bo-legend"><span v-for="[k, l, c] in MOVE_KEYS" :key="k"><i class="bo-sw" :style="{ background: c }"></i>{{ l }}</span></div>
        </div>
        <div class="bo-readout">
          <div><span class="bo-hint">{{ sel.label }}</span><strong>{{ signed(sel.net) }} net</strong></div>
          <div v-for="[k, l, c] in MOVE_KEYS" :key="k"><span class="bo-hint"><i class="bo-sw" :style="{ background: c }"></i>{{ l }}</span><strong>{{ k === 'c' || k === 'h' ? '−' : '+' }}{{ money(sel[k]) }}</strong></div>
        </div>
        <div>
          <div class="bo-stackbars">
            <button v-for="(m, i) in months" :key="m.label" :class="{ on: month === i }" :aria-pressed="month === i" :aria-label="`${m.label}: new ${money(m.n)}, expansion ${money(m.e)}, contraction ${money(m.c)}, churn ${money(m.h)}`" @click="month = i" @mouseenter="month = i">
              <div v-for="[k, , c] in [...MOVE_KEYS].reverse()" :key="k" :style="{ height: (m[k] / moveMax * 100) + '%', background: c }"></div>
            </button>
          </div>
          <div class="bo-axis" style="padding-left: 0; gap: 8px; margin-top: 6px"><span v-for="(m, i) in months" :key="m.label" :class="{ on: month === i }">{{ m.short }}</span></div>
        </div>
      </section>
    </div>

    <!-- ================= Invoices ================= -->
    <section v-if="tab === 'invoices'" id="fin-panel-invoices" role="tabpanel" aria-labelledby="fin-tab-invoices" class="bo-card">
      <div class="bo-pad bo-stack" style="padding-bottom: 14px">
        <div class="bo-between" style="align-items: center">
          <div>
            <h2 class="bo-h2">Invoices <span class="bo-hint" style="font-weight: 400">· {{ filtered.length }} of {{ INVOICES.length }}</span></h2>
            <div class="bo-hint">{{ usd(totals.total) }} invoiced · <strong :style="{ color: totals.due ? 'var(--bo-bad)' : 'inherit' }">{{ usd(totals.due) }} outstanding</strong><template v-if="totals.overdue"> · {{ totals.overdue }} overdue</template></div>
          </div>
          <div class="bo-rowflex">
            <div style="position: relative; width: 300px; max-width: 100%">
              <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true" style="position: absolute; left: 12px; top: 11px; color: var(--bo-muted)"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input v-model="q" class="bo-in" type="search" placeholder="Invoice, workspace, ID, admin or email" aria-label="Search invoices" style="padding-left: 38px" />
            </div>
            <div class="bo-menuwrap">
              <button class="bo-btn pri" :aria-expanded="menuOpen" aria-haspopup="menu" @click.stop="menuOpen = !menuOpen">
                <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
                Export {{ selected.length ? selected.length + ' selected' : filtered.length }}
              </button>
              <div v-if="menuOpen" class="bo-menu" role="menu">
                <div class="bo-menu-head">{{ selected.length ? `${selected.length} selected invoices` : `${filtered.length} invoices in the current view` }}</div>
                <button role="menuitem" @click="exportAs('xlsx')"><span><strong>Excel (.xlsx)</strong><span class="bo-hint">Invoices and line items, one sheet each</span></span></button>
                <button role="menuitem" @click="exportAs('pdf-list')"><span><strong>PDF list</strong><span class="bo-hint">Printable table with totals</span></span></button>
                <button role="menuitem" @click="exportAs('pdf-docs')"><span><strong>Invoice PDFs</strong><span class="bo-hint">Full invoices, one per page</span></span></button>
              </div>
            </div>
          </div>
        </div>


        <div class="bo-filters">
          <div>
            <div class="bo-flabel bo-thtip"><label for="fin-status">Status</label><InfoTip :text="STATUS_TIP" label="What each invoice status means" /></div>
            <select id="fin-status" v-model="status" class="bo-in">
              <option value="all">All statuses ({{ base.length }})</option>
              <option v-for="s in INVOICE_STATUSES" :key="s.id" :value="s.id">{{ s.id }} ({{ statusCounts[s.id] }})</option>
            </select>
          </div>
          <div>
            <label class="bo-flabel" for="fin-type">Invoice type</label>
            <select id="fin-type" v-model="type" class="bo-in">
              <option value="all">All types</option>
              <option v-for="t in INVOICE_TYPES" :key="t.id" :value="t.id">{{ t.id }}</option>
            </select>
          </div>
          <div>
            <label class="bo-flabel" for="fin-int">Billing interval</label>
            <select id="fin-int" v-model="interval" class="bo-in">
              <option value="all">All intervals</option>
              <option value="MONTHLY">Monthly</option>
              <option value="ANNUAL">Annual</option>
            </select>
          </div>
          <DateRangeFilter id="fin-issued" v-model:when="issued" v-model:from="from" v-model:to="to" label="Issued" all-label="Any date" :max="DATA_TODAY" />
          <div class="bo-factions">
            <button class="bo-btn" :disabled="!hasFilters" @click="clearFilters">Clear filters</button>
          </div>
        </div>

        <div v-if="selected.length" class="bo-bulk" role="region" aria-label="Bulk actions">
          <strong>{{ selected.length }} selected</strong>
          <span v-if="hiddenSelected" style="color: #c3cde0; font-size: 13px">({{ hiddenSelected }} hidden by filters)</span>
          <button v-if="selected.length < filtered.length" class="bo-link" @click="selectAllMatching">Select all {{ filtered.length }}</button>
          <span style="flex: 1"></span>
          <button class="bo-btn" @click="exportAs('pdf-docs')">Download invoices</button>
          <button class="bo-btn" @click="exportAs('xlsx')">Excel</button>
          <button class="bo-btn" @click="exportAs('pdf-list')">PDF list</button>
          <button class="bo-btn" @click="clearSelection">Clear</button>
        </div>
      </div>

      <div class="bo-tablewrap">
        <table class="bo-table roomy dense">
          <thead>
            <tr>
              <th class="cb"><input type="checkbox" class="bo-cb" :checked="pageAll" :indeterminate.prop="pageSome" :disabled="!paged.length" aria-label="Select all invoices on this page" @change="togglePage" /></th>
              <th><span class="bo-thtip">Invoice <InfoTip text="Invoice number and what the invoice was for. Types: new subscription, renewal, plan change, extra seats, add-on." label="About invoice types" /></span></th>
              <th>Workspace</th>
              <th><span class="bo-thtip">Plan · seats <InfoTip text="Plan, billing interval and seats on the subscription when the invoice was issued. Seats = included in the plan + extra seats billed at $35 per seat per month." label="About the plan and seats column" /></span></th>
              <th>Add-ons</th>
              <th class="bo-num" :aria-sort="ariaSort('total')"><button class="bo-link" style="color: inherit; font-size: 12px" @click="sortBy('total')">Amount {{ sortKey === 'total' ? (sortDir === 'asc' ? '↑' : '↓') : '' }}</button></th>
              <th><span class="bo-thtip">Status <InfoTip :text="STATUS_TIP" label="What each invoice status means" /></span></th>
              <th :aria-sort="ariaSort('issued')"><button class="bo-link" style="color: inherit; font-size: 12px" @click="sortBy('issued')">Issued {{ sortKey === 'issued' ? (sortDir === 'asc' ? '↑' : '↓') : '' }}</button></th>
              <th :aria-sort="ariaSort('due')"><span class="bo-thtip"><button class="bo-link" style="color: inherit; font-size: 12px" @click="sortBy('due')">Due {{ sortKey === 'due' ? (sortDir === 'asc' ? '↑' : '↓') : '' }}</button><InfoTip text="Every invoice is due on its issue date and charged to the card on file. ListaCRM takes payment cards only." label="About due dates" align="right" /></span></th>
              <th class="bo-act">Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="i in paged" :key="i.id" class="click" :class="{ sel: selSet.has(i.id) }" @click="openInvoice(i)">
              <td class="cb" @click.stop><input type="checkbox" class="bo-cb" :checked="selSet.has(i.id)" :aria-label="`Select ${i.id}`" @change="toggle(i.id)" /></td>
              <td class="nowrap">
                <button class="bo-link bo-mono" style="color: var(--bo-text); font-size: 12.5px" @click.stop="openInvoice(i)">{{ i.id }}</button>
                <div class="bo-sub2" :title="typeHelp(i.type)">{{ i.type }}</div>
              </td>
              <td style="min-width: 160px">
                <div style="font-weight: 600">{{ i.workspace }}</div>
                <div class="bo-sub2">{{ i.wsId }} · {{ i.admin }}</div>
              </td>
              <td class="nowrap">
                <div style="font-weight: 600"><i class="bo-dot" :style="{ background: planColor(i.plan) }"></i>{{ i.plan }} <span class="bo-hint" style="font-weight: 400">· {{ INTERVAL_SHORT[i.interval] }}</span></div>
                <div class="bo-sub2">{{ i.seats.total }} {{ i.seats.total === 1 ? 'seat' : 'seats' }} · {{ i.seats.included }} incl.{{ i.seats.extra ? ` + ${i.seats.extra} extra` : '' }}</div>
              </td>
              <td style="min-width: 120px">
                <div v-if="i.addons.length" style="display: flex; flex-direction: column; align-items: flex-start; gap: 3px">
                  <span v-for="a in addonsShort(i)" :key="a.id" class="bo-tag" style="font-size: 11px; padding: 1px 8px; white-space: nowrap">{{ a.id }}{{ a.qty > 1 ? ' ×' + a.qty : '' }}</span>
                  <span v-if="i.addons.length > 2" class="bo-hint">+{{ i.addons.length - 2 }} more</span>
                </div>
                <span v-else class="bo-hint">None</span>
              </td>
              <td class="bo-num nowrap">
                <div style="font-weight: 700">{{ usd(i.total) }}</div>
                <div v-if="i.discount" class="bo-sub2" style="color: var(--bo-good)" :title="`Promo code ${i.discount.code}`">−{{ usd(i.discount.amount) }} promo</div>
              </td>
              <td class="nowrap">
                <span class="bo-pill" :class="statusTone(i.status)" :title="statusHelp(i.status)">{{ i.status }}</span>
                <div class="bo-sub2">{{ statusNote(i) }}</div>
              </td>
              <td class="nowrap">{{ fmtDate(i.issued) }}</td>
              <td class="nowrap" :class="{ 'bo-due-late': i.overdue }">{{ fmtDate(i.due) }}</td>
              <td class="bo-act" @click.stop>
                <div class="bo-rowflex" style="gap: 8px; justify-content: flex-end; flex-wrap: nowrap">
                  <button class="bo-btn sm" @click="openInvoice(i)">View</button>
                  <button class="bo-iconbtn" :aria-label="`Download ${i.id} as PDF`" title="Download PDF" @click="downloadOne(i)"><svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" /></svg></button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!paged.length" class="bo-empty">
          <div style="font-weight: 600; color: var(--bo-text)">No invoices match these filters.</div>
          <div style="margin: 4px 0 12px">Try another status, plan or date range.</div>
          <button class="bo-btn" @click="clearFilters(); store.filters.plan = 'all'">Clear all filters</button>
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
        <nav class="pages" aria-label="Invoice pages">
          <button class="pg" :disabled="page === 1" aria-label="Previous page" @click="page--">‹</button>
          <button v-for="n in pages" :key="n" class="pg" :class="{ on: page === n }" :aria-current="page === n ? 'page' : undefined" @click="page = n">{{ n }}</button>
          <button class="pg" :disabled="page === pages" aria-label="Next page" @click="page++">›</button>
        </nav>
      </div>
    </section>

    <!-- ================= Churn & retention ================= -->
    <div v-if="tab === 'churn'" id="fin-panel-churn" role="tabpanel" aria-labelledby="fin-tab-churn" class="bo-stack" style="gap: 16px">
      <div class="bo-hint">All cards use the same window: <strong style="color: var(--bo-text)">{{ pd.label }}</strong> · {{ data.period.range }}. Revenue figures use MRR at the start of the window ({{ churn.w.months }}).</div>
      <section class="bo-grid-stats fin-churn-grid" aria-label="Churn and retention KPIs">
        <div class="bo-card bo-stat">
          <div class="bo-kpi-label bo-thtip">Logo churn · {{ pdShort }} <InfoTip :text="churn.logo.help" label="How logo churn is calculated" /></div>
          <div class="bo-kpi-value sm">{{ churn.logo.value }}</div>
          <div class="bo-hint">cancellations ÷ active at period start</div>
        </div>
        <div class="bo-card bo-stat">
          <div class="bo-kpi-label bo-thtip">Gross revenue churn · {{ pdShort }} <InfoTip text="(Contraction + churned MRR in the period) ÷ MRR at the start of the period. Expansion is not netted off." label="How gross revenue churn is calculated" /></div>
          <div class="bo-kpi-value sm">{{ churn.w.gross.toFixed(1) }}%</div>
          <div class="bo-hint">MRR lost to downgrades and cancellations</div>
        </div>
        <div class="bo-card bo-stat">
          <div class="bo-kpi-label bo-thtip">Net revenue churn · {{ pdShort }} <InfoTip text="(Contraction + churned MRR − expansion MRR in the period) ÷ MRR at the start of the period. Negative means expansion outgrew losses." label="How net revenue churn is calculated" /></div>
          <div class="bo-kpi-value sm" :style="{ color: churn.w.net < 0 ? 'var(--bo-good)' : 'inherit' }">{{ churn.w.net.toFixed(1) }}%</div>
          <div class="bo-hint">{{ churn.w.net < 0 ? 'expansion offsets losses' : 'after expansion' }}</div>
        </div>
        <div class="bo-card bo-stat">
          <div class="bo-kpi-label bo-thtip">Gross revenue retention · {{ pdShort }} <InfoTip text="GRR: (MRR at period start − contraction − churned MRR) ÷ MRR at period start. Expansion is not counted, so it can’t go above 100%." label="How gross revenue retention is calculated" /></div>
          <div class="bo-kpi-value sm">{{ churn.w.grr.toFixed(1) }}%</div>
          <div class="bo-hint">existing MRR kept, without expansion</div>
        </div>
        <div class="bo-card bo-stat">
          <div class="bo-kpi-label bo-thtip">Net revenue retention · {{ pdShort }} <InfoTip text="NRR: (MRR at period start + expansion − contraction − churned MRR) ÷ MRR at period start. New workspaces are not counted. Above 100% means existing customers grow faster than they leave." label="How net revenue retention is calculated" align="right" /></div>
          <div class="bo-kpi-value sm" :style="{ color: churn.w.nrr >= 100 ? 'var(--bo-good)' : 'inherit' }">{{ churn.w.nrr.toFixed(1) }}%</div>
          <div class="bo-hint">existing MRR kept, with expansion</div>
        </div>
        <div class="bo-card bo-stat">
          <div class="bo-kpi-label bo-thtip">Reactivations · {{ pdShort }} <InfoTip text="Workspaces that canceled or failed payment and started a paid subscription again in the period." label="About reactivations" align="right" /></div>
          <div class="bo-kpi-value sm">{{ reactivations }}</div>
          <div class="bo-hint">returned to a paid plan</div>
        </div>
      </section>

      <div class="bo-split">
        <section class="bo-card bo-pad bo-stack bo-col-main">
          <div class="bo-between">
            <div>
              <h2 class="bo-h2 bo-thtip">Revenue churn over time <InfoTip text="Gross churn counts all lost MRR. Net churn subtracts expansion, so it can go below zero." label="About revenue churn" /></h2>
              <div class="bo-hint">Gross vs net (after expansion), % of MRR per month</div>
            </div>
            <div class="bo-legend"><span><i class="bo-sw" style="background: #b3430b"></i>Gross</span><span><i class="bo-sw" style="background: #f2b46a"></i>Net</span></div>
          </div>
          <div class="bo-readout" style="grid-template-columns: repeat(3, minmax(100px, auto))">
            <div><span class="bo-hint">Month</span><strong>{{ churn.rows[churnMonth].full }}</strong></div>
            <div><span class="bo-hint">Gross</span><strong>{{ churn.rows[churnMonth].gross.toFixed(2) }}%</strong></div>
            <div><span class="bo-hint">Net</span><strong>{{ churn.rows[churnMonth].net.toFixed(2) }}%</strong></div>
          </div>
          <div>
            <div class="bo-divbars">
              <button v-for="(r, i) in churn.rows" :key="r.full" :class="{ on: churnMonth === i }" :aria-pressed="churnMonth === i" :aria-label="`${r.full}: gross ${r.gross.toFixed(2)}%, net ${r.net.toFixed(2)}%`" @click="churnMonth = i" @mouseenter="churnMonth = i">
                <div class="half top">
                  <div class="b" :style="{ height: (r.gross / churn.max * 100) + '%', background: '#b3430b', borderRadius: '3px 3px 0 0' }"></div>
                  <div class="b" :style="{ height: (Math.max(0, r.net) / churn.max * 100) + '%', background: '#f2b46a', borderRadius: '3px 3px 0 0' }"></div>
                </div>
                <div class="half bot">
                  <div class="b"></div>
                  <div class="b" :style="{ height: (Math.max(0, -r.net) / churn.max * 100) + '%', background: '#f2b46a', borderRadius: '0 0 3px 3px' }"></div>
                </div>
              </button>
            </div>
            <div class="bo-axis" style="padding-left: 0; gap: 8px; margin-top: 6px"><span v-for="(r, i) in churn.rows" :key="r.full" :class="{ on: churnMonth === i }">{{ r.label }}</span></div>
          </div>
        </section>

        <section class="bo-card bo-pad bo-stack bo-col-side">
          <div>
            <h2 class="bo-h2 bo-thtip">Voluntary vs involuntary <InfoTip text="Voluntary: the customer canceled. Involuntary: the subscription ended after payment retries failed. Estimated until the exit-survey and dunning feeds are connected." label="About voluntary and involuntary churn" align="right" /></h2>
            <div class="bo-hint">Share of churned workspaces · estimated</div>
          </div>
          <div style="display: flex; justify-content: center">
            <div class="bo-donut" :style="{ background: `conic-gradient(#3d2a9e 0% ${CHURN_SPLIT.voluntary}%, #b3430b ${CHURN_SPLIT.voluntary}% 100%)` }" role="img" :aria-label="`Voluntary ${CHURN_SPLIT.voluntary}%, involuntary ${CHURN_SPLIT.involuntary}%`">
              <div class="bo-donut-hole"><div style="font-size: 17px; font-weight: 700">{{ CHURN_SPLIT.involuntary }}%</div><div class="bo-hint">involuntary</div></div>
            </div>
          </div>
          <div class="bo-legend" style="justify-content: center"><span><i class="bo-sw" style="background: #3d2a9e"></i>Voluntary {{ CHURN_SPLIT.voluntary }}%</span><span><i class="bo-sw" style="background: #b3430b"></i>Involuntary {{ CHURN_SPLIT.involuntary }}%</span></div>
          <div class="bo-banner warn note" style="font-size: 12px">Estimate based on a payment-failure heuristic. Real signal unavailable.</div>
        </section>
      </div>

      <div class="bo-grid-2">
        <section class="bo-card bo-pad bo-stack">
          <div>
            <h2 class="bo-h2 bo-thtip">Cancellation reasons <InfoTip text="Reasons selected in the exit survey when a workspace cancels. Seeded sample until the survey feed is connected." label="About cancellation reasons" /></h2>
            <div class="bo-hint">From exit survey · {{ reasonsTotal }} responses · sample data</div>
          </div>
          <div class="bo-reasons">
            <div v-for="r in CANCEL_REASONS" :key="r.reason" class="bo-reason">
              <div class="bo-reason-row"><span>{{ r.reason }}</span><span class="bo-num"><strong>{{ r.n }}</strong> <span class="bo-hint">· {{ Math.round(r.n / reasonsTotal * 100) }}%</span></span></div>
              <div class="bo-reason-bar" role="img" :aria-label="`${r.reason}: ${Math.round(r.n / reasonsTotal * 100)}%`"><div :style="{ width: (r.n / reasonsTotal * 100) + '%' }"></div></div>
            </div>
          </div>
        </section>

        <section class="bo-card bo-pad bo-stack">
          <div>
            <h2 class="bo-h2 bo-thtip">Cohort revenue retention <InfoTip text="Share of a signup cohort’s starting MRR still billed each month after signup. Above 100% means expansion outgrew churn." label="About cohort retention" align="right" /></h2>
            <div class="bo-hint">% of cohort MRR remaining, by months since signup</div>
          </div>
          <div class="bo-cohort" role="table" aria-label="Cohort revenue retention">
            <div class="bo-cohort-row head" role="row"><span role="columnheader">Cohort</span><span v-for="n in 6" :key="n" role="columnheader">M{{ n - 1 }}</span></div>
            <div v-for="c in COHORTS" :key="c.label" class="bo-cohort-row" role="row">
              <span role="rowheader">{{ c.label }}</span>
              <span v-for="n in 6" :key="n" role="cell" :class="{ cell: c.v[n - 1] != null }" :style="c.v[n - 1] != null ? { background: heat(c.v[n - 1]) } : null" :title="c.v[n - 1] != null ? `${c.label} · month ${n - 1}: ${c.v[n - 1]}% of starting MRR` : null">{{ c.v[n - 1] ?? '' }}</span>
            </div>
          </div>
        </section>
      </div>
    </div>

    <div class="bo-hint" aria-live="polite" style="min-height: 1px">
      <div v-if="toast" class="bo-banner" style="position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 70; box-shadow: 0 10px 30px rgba(15,23,42,.18)">{{ toast }}</div>
    </div>


    <!-- ================= Invoice drawer ================= -->
    <template v-if="active">
      <div class="bo-scrim" @click="closeInvoice"></div>
      <aside class="bo-drawer" role="dialog" aria-modal="true" :aria-label="`Invoice ${active.id}`">
        <div class="bo-drawer-head">
          <div class="bo-between" style="align-items: center">
            <div class="bo-rowflex" style="gap: 10px">
              <span class="bo-mono" style="font-size: 15px">{{ active.id }}</span>
              <span class="bo-pill" :class="statusTone(active.status)">{{ active.status }}</span>
            </div>
            <button ref="closeBtn" class="bo-iconbtn" aria-label="Close invoice" @click="closeInvoice">
              <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
          <div class="bo-between" style="align-items: flex-end">
            <div>
              <div class="bo-kpi-value">{{ usd(active.total) }}</div>
              <div class="bo-hint">{{ active.type }} · issued {{ fmtDate(active.issued) }} · due <span :class="{ 'bo-due-late': active.overdue }">{{ fmtDate(active.due) }}</span></div>
            </div>
            <button class="bo-btn pri" @click="downloadOne(active)">
              <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></svg>
              Download PDF
            </button>
          </div>
          <div class="bo-hint">{{ statusHelp(active.status) }}</div>
        </div>
        <div class="bo-drawer-body">
          <section class="bo-card bo-pad">
            <h2 class="bo-h2" style="font-size: 15px; margin-bottom: 6px">Workspace</h2>
            <div class="bo-kv"><span>Workspace</span><span><RouterLink class="bo-link" style="font-size: 14px" :to="{ name: 'customers', query: { q: active.workspace } }">{{ active.workspace }}</RouterLink> <span class="bo-hint">{{ active.wsId }}</span></span></div>
            <div class="bo-kv"><span>Billing admin</span><span>{{ active.admin }}<div class="bo-hint" style="font-weight: 400">{{ active.email }}</div></span></div>
            <div class="bo-kv"><span class="bo-thtip">Plan <InfoTip text="Plan on the subscription when this invoice was issued. It may differ from the workspace’s plan today." label="About the plan at invoice time" /></span><span><i class="bo-dot" :style="{ background: planColor(active.plan) }"></i>{{ active.plan }} · {{ INTERVAL_SHORT[active.interval] }}</span></div>
            <div class="bo-kv"><span>Seats</span><span>{{ active.seats.total }} <span class="bo-hint" style="font-weight: 400">· {{ active.seats.included }} included{{ active.seats.extra ? ` + ${active.seats.extra} extra` : '' }}</span></span></div>
            <div class="bo-kv"><span>Add-ons</span><span>
              <span v-if="!active.addons.length" class="bo-hint">None</span>
              <span v-else class="bo-rowflex" style="gap: 4px"><span v-for="a in active.addons" :key="a.id" class="bo-tag">{{ a.id }}{{ a.qty > 1 ? ' ×' + a.qty : '' }}</span></span>
            </span></div>
          </section>

          <section class="bo-card bo-pad">
            <h2 class="bo-h2" style="font-size: 15px; margin-bottom: 6px">Invoice</h2>
            <div class="bo-kv"><span>Type</span><span>{{ active.type }}<div class="bo-hint" style="font-weight: 400">{{ typeHelp(active.type) }}</div></span></div>
            <div v-if="active.period" class="bo-kv"><span>Billing period</span><span>{{ active.period }}</span></div>
            <div class="bo-kv"><span>Issued</span><span>{{ fmtDate(active.issued) }}</span></div>
            <div class="bo-kv"><span>Due</span><span :class="{ 'bo-due-late': active.overdue }">{{ fmtDate(active.due) }} <span class="bo-hint" style="font-weight: 400">· {{ active.terms }}</span></span></div>
            <div class="bo-kv"><span>Paid on</span><span>{{ active.paidAt ? fmtDate(active.paidAt) : '—' }}</span></div>
            <div class="bo-kv"><span>Payment method</span><span>{{ active.pm }}</span></div>
            <div class="bo-kv"><span>Stripe invoice</span><span class="bo-mono" style="font-size: 12px">{{ active.stripeId }}</span></div>
          </section>

          <section class="bo-card">
            <div class="bo-pad" style="padding-bottom: 6px"><h2 class="bo-h2" style="font-size: 15px">Line items</h2></div>
            <table class="bo-table">
              <thead><tr><th>Description</th><th class="bo-num">Qty</th><th class="bo-num">Unit</th><th class="bo-num">Amount</th></tr></thead>
              <tbody>
                <tr v-for="l in active.lines" :key="l.desc">
                  <td><div style="font-weight: 600">{{ l.desc }}</div><div class="bo-sub2">{{ l.detail }}</div></td>
                  <td class="bo-num">{{ l.qty }}</td>
                  <td class="bo-num nowrap">{{ usd(l.unit) }}</td>
                  <td class="bo-num nowrap">{{ usd(l.amount) }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr><td colspan="3" style="font-weight: 400; color: var(--bo-muted)">Subtotal</td><td class="bo-num" style="font-weight: 400">{{ usd(active.subtotal) }}</td></tr>
                <tr v-if="active.discount"><td colspan="3" style="font-weight: 400; color: var(--bo-muted); border-top: 0">Discount · {{ active.discount.code }}</td><td class="bo-num" style="font-weight: 400; color: var(--bo-good); border-top: 0">−{{ usd(active.discount.amount) }}</td></tr>
                <tr><td colspan="3" style="font-weight: 400; color: var(--bo-muted); border-top: 0">Tax</td><td class="bo-num" style="font-weight: 400; border-top: 0">{{ usd(active.tax) }}</td></tr>
                <tr><td colspan="3">Total</td><td class="bo-num">{{ usd(active.total) }}</td></tr>
                <tr><td colspan="3" style="font-weight: 400; color: var(--bo-muted); border-top: 0">Amount paid</td><td class="bo-num" style="font-weight: 400; border-top: 0">{{ usd(active.amountPaid) }}</td></tr>
                <tr><td colspan="3" style="border-top: 0">Amount due</td><td class="bo-num" style="border-top: 0" :style="{ color: active.amountDue ? 'var(--bo-bad)' : 'inherit' }">{{ usd(active.amountDue) }}</td></tr>
              </tfoot>
            </table>
          </section>

          <section class="bo-card bo-pad">
            <h2 class="bo-h2" style="font-size: 15px; margin-bottom: 6px">Payment history</h2>
            <div class="bo-tl">
              <div v-for="(e, n) in invoiceTimeline(active)" :key="n" class="bo-tl-item">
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
