<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEnterpriseStore } from '../store/enterprise'
import { STAGES, stageById, OPERATORS, operatorById, COUNTRIES, countryByCode, SOURCES, ACTIVITY_TYPES, SYSTEM_TYPES, LOST_REASONS, ago } from '../data/enterprise'
import { fmtDate, fmtDateTime } from '../utils/format'
import InfoTip from '../components/InfoTip.vue'
import BoDialog from '../components/BoDialog.vue'

const store = useEnterpriseStore()
const route = useRoute(), router = useRouter()

/* ---------- View + filters ---------- */
const view = ref(route.query.view === 'list' ? 'list' : 'kanban')
watch(view, v => router.replace({ query: { ...route.query, view: v } }))
const q = ref(''), operator = ref('all'), country = ref('all'), source = ref('all')
const hasFilters = computed(() => q.value || operator.value !== 'all' || country.value !== 'all' || source.value !== 'all')
const clearFilters = () => { q.value = ''; operator.value = 'all'; country.value = 'all'; source.value = 'all' }
const name = l => `${l.first} ${l.last}`
const filtered = computed(() => store.leads.filter(l => {
  if (operator.value === 'unassigned' ? l.operator : operator.value !== 'all' && l.operator !== operator.value) return false
  if (country.value !== 'all' && l.country !== country.value) return false
  if (source.value !== 'all' && l.source !== source.value) return false
  const s = q.value.trim().toLowerCase()
  if (s && ![l.brokerage, name(l), l.email, l.brokerEmail, l.id].some(v => v.toLowerCase().includes(s))) return false
  return true
}).sort((a, b) => (a.submitted < b.submitted ? 1 : -1)))
const byStage = computed(() => Object.fromEntries(STAGES.map(s => [s.id, filtered.value.filter(l => l.stage === s.id)])))
const stats = computed(() => STAGES.map(s => { const ls = store.leads.filter(l => l.stage === s.id); return { ...s, count: ls.length, seats: ls.reduce((x, l) => x + l.agents, 0) } }))
const seats = n => n.toLocaleString('en-US')

/* ---------- Activity helpers ---------- */
const typeLabel = t => (ACTIVITY_TYPES.find(a => a.id === t) || {}).label || SYSTEM_TYPES[t] || t
const typeIcon = t => (ACTIVITY_TYPES.find(a => a.id === t) || {}).icon
const humanCount = id => store.activities.filter(a => a.leadId === id && !['created', 'assign', 'stage'].includes(a.type)).length
const feed = computed(() => {
  const ids = new Set(filtered.value.map(l => l.id))
  return store.activities.filter(a => ids.has(a.leadId)).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 12)
})
const feedType = ref('all')
const feedShown = computed(() => feed.value.filter(a => feedType.value === 'all' || (feedType.value === 'system' ? ['created', 'assign', 'stage'].includes(a.type) : a.type === feedType.value)))

/* ---------- Toast ---------- */
const toast = ref(null); let tt
const say = (title, msg, tone = 'ok') => { toast.value = { title, msg, tone }; clearTimeout(tt); tt = setTimeout(() => (toast.value = null), 4000) }

/* ---------- Dialogs: assign + move ---------- */
const assignDlg = ref(null) // { id, then: stageId|null }
const assignTo = ref(''), assignErr = ref('')
const openAssign = (id, then = null) => { assignDlg.value = { id, then }; assignTo.value = store.lead(id).operator || ''; assignErr.value = '' }
const confirmAssign = () => {
  if (!assignTo.value) { assignErr.value = 'Choose an operator.'; return }
  const { id, then } = assignDlg.value
  store.assign(id, assignTo.value); assignDlg.value = null
  say('Operator assigned', `${operatorById(assignTo.value).name} now owns ${store.lead(id).brokerage}.`)
  if (then) requestMove(id, then)
}
const moveDlg = ref(null) // { id }
const moveTo = ref(''), moveReason = ref(''), moveNote = ref(''), moveErr = ref({})
const openMove = (id, stage = '') => {
  const l = store.lead(id)
  if (!l.operator) { openAssign(id, stage || null); return }
  moveDlg.value = { id }; moveTo.value = stage && stage !== l.stage ? stage : ''; moveReason.value = ''; moveNote.value = ''; moveErr.value = {}
}
const confirmMove = () => {
  const e = {}
  if (!moveTo.value) e.stage = 'Choose the new stage.'
  if (moveTo.value === 'lost' && !moveReason.value) e.reason = 'Choose why the lead was lost.'
  moveErr.value = e; if (Object.keys(e).length) return
  const { id } = moveDlg.value
  const r = store.moveStage(id, moveTo.value, { reason: moveReason.value, note: moveNote.value.trim() })
  if (!r.ok) { moveErr.value = { stage: r.error }; return }
  moveDlg.value = null; say('Stage changed', `${store.lead(id).brokerage} moved to ${stageById(moveTo.value).label}.`)
}
// Drag & drop and quick moves: dialogs only when something is required (operator or lost reason)
const requestMove = (id, stage) => {
  const l = store.lead(id); if (!l || l.stage === stage) return
  if (!l.operator) return openAssign(id, stage)
  if (stage === 'lost') return openMove(id, 'lost')
  const r = store.moveStage(id, stage)
  if (r.ok) say('Stage changed', `${l.brokerage} moved to ${stageById(stage).label}.`)
}
const dragId = ref(null), dropOn = ref(null)
const onDrop = s => { if (dragId.value) requestMove(dragId.value, s); dragId.value = null; dropOn.value = null }

/* ---------- Lead drawer ---------- */
const activeId = ref(null)
const active = computed(() => (activeId.value ? store.lead(activeId.value) : null))
const tab = ref('details')
const openLead = (id, t = 'details') => { activeId.value = id; tab.value = t; logType.value = 'call'; logText.value = ''; logErr.value = '' }
const closeLead = () => { activeId.value = null }
const logType = ref('call'), logText = ref(''), logErr = ref('')
const saveLog = () => {
  const r = store.logActivity(activeId.value, logType.value, logText.value)
  if (!r.ok) { logErr.value = r.error; return }
  logText.value = ''; logErr.value = ''; say('Activity logged', `${typeLabel(logType.value)} added to ${active.value.brokerage}.`)
}
const phone = l => `${countryByCode(l.country).dial} ${l.phone}`
const tone = s => stageById(s).tone
</script>

<template>
  <div class="bo-page">
    <!-- Page header -->
    <div class="bo-between" style="align-items: flex-end">
      <div style="flex: 1 1 320px">
        <h1 class="bo-h1">Enterprise &amp; sales</h1>
        <div class="bo-sub">Requests from the Enterprise plan form, tracked from first contact to won or lost.</div>
      </div>
    </div>

    <!-- Stage stats -->
    <section class="bo-grid-5" aria-label="Leads by stage">
      <div v-for="s in stats" :key="s.id" class="bo-card bo-stat bo-accent" :class="'acc-' + s.accent">
        <div class="bo-kpi-label bo-thtip">{{ s.label }} <InfoTip :text="s.help" :label="`About the ${s.label} stage`" :align="s.id === 'lost' ? 'right' : 'left'" /></div>
        <div class="bo-kpi-value sm">{{ s.count }}</div>
        <div class="bo-hint">{{ seats(s.seats) }} seats</div>
      </div>
    </section>

    <!-- Toolbar -->
    <section class="bo-card bo-pad bo-stack" style="gap: 12px">
      <div class="bo-between" style="align-items: center">
        <div class="bo-segs compact" role="group" aria-label="View">
          <button class="bo-seg" :class="{ on: view === 'kanban' }" :aria-pressed="view === 'kanban'" @click="view = 'kanban'">
            <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true" style="width: 16px; height: 16px; vertical-align: -3px; margin-right: 6px"><path d="M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z" /></svg>Kanban
          </button>
          <button class="bo-seg" :class="{ on: view === 'list' }" :aria-pressed="view === 'list'" @click="view = 'list'">
            <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true" style="width: 16px; height: 16px; vertical-align: -3px; margin-right: 6px"><path d="M4 6h16M4 12h16M4 18h16" /></svg>List
          </button>
        </div>
        <div class="bo-hint">{{ filtered.length }} of {{ store.leads.length }} leads</div>
      </div>
      <div class="bo-filters">
        <div style="grid-column: span 2">
          <label class="bo-flabel" for="ent-q">Search</label>
          <input id="ent-q" v-model="q" class="bo-in" type="search" placeholder="Brokerage, contact, email or lead ID" />
        </div>
        <div>
          <label class="bo-flabel" for="ent-op">Operator</label>
          <select id="ent-op" v-model="operator" class="bo-in">
            <option value="all">All operators</option><option value="unassigned">Unassigned</option>
            <option v-for="o in OPERATORS" :key="o.id" :value="o.id">{{ o.name }}</option>
          </select>
        </div>
        <div>
          <label class="bo-flabel" for="ent-country">Country</label>
          <select id="ent-country" v-model="country" class="bo-in">
            <option value="all">All countries</option>
            <option v-for="c in COUNTRIES" :key="c.code" :value="c.code">{{ c.name }}</option>
          </select>
        </div>
        <div>
          <label class="bo-flabel" for="ent-src">Source</label>
          <select id="ent-src" v-model="source" class="bo-in">
            <option value="all">All sources</option>
            <option v-for="s in SOURCES" :key="s" :value="s">{{ s }}</option>
          </select>
        </div>
        <div class="bo-rowflex" style="min-height: 40px"><button class="bo-btn" :disabled="!hasFilters" @click="clearFilters">Clear filters</button></div>
      </div>
    </section>

    <div class="bo-stack" style="gap: 16px">
      <!-- Board / list -->
      <div>
        <div v-if="!filtered.length" class="bo-card bo-empty">
          <div style="font-weight: 600; color: var(--bo-text)">No leads match these filters.</div>
          <div style="margin: 4px 0 12px">Try another operator, country or source.</div>
          <button class="bo-btn" @click="clearFilters">Clear filters</button>
        </div>

        <div v-else-if="view === 'kanban'" class="bo-board" aria-label="Pipeline">
          <section
            v-for="s in STAGES" :key="s.id" class="bo-kcol" :class="{ drop: dropOn === s.id }" :aria-label="`${s.label} column`"
            @dragover.prevent="dropOn = s.id" @dragleave="dropOn = dropOn === s.id ? null : dropOn" @drop.prevent="onDrop(s.id)"
          >
            <header class="bo-kcol-head">
              <div><strong>{{ s.label }}</strong> <span class="bo-hint">· {{ byStage[s.id].length }}</span></div>
              <span class="bo-hint">{{ seats(byStage[s.id].reduce((x, l) => x + l.agents, 0)) }} seats</span>
            </header>
            <article
              v-for="l in byStage[s.id]" :key="l.id" class="bo-lead" draggable="true" tabindex="0" :aria-label="`${l.brokerage}, ${s.label}. Press Enter to open.`"
              @dragstart="dragId = l.id" @dragend="dragId = null; dropOn = null" @click="openLead(l.id)" @keydown.enter="openLead(l.id)"
            >
              <div class="bo-between" style="gap: 6px; flex-wrap: nowrap">
                <strong class="bo-lead-title">{{ l.brokerage }}</strong>
                <span class="bo-cc" :title="countryByCode(l.country).name">{{ l.country }}</span>
              </div>
              <div class="bo-sub2">{{ name(l) }} · {{ l.agents }} agents · {{ l.offices }} offices</div>
              <div class="bo-lead-act" @click.stop="openLead(l.id, 'activity')">
                <template v-if="store.lastActivity(l.id)">
                  <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path :d="typeIcon(store.lastActivity(l.id).type)" /></svg>
                  <span class="bo-lead-act-text">{{ store.lastActivity(l.id).text }}</span>
                </template>
                <span v-else class="bo-hint">No activity yet</span>
              </div>
              <div class="bo-between" style="align-items: center; flex-wrap: nowrap">
                <span v-if="l.operator" class="bo-av sm" :title="operatorById(l.operator).name">{{ operatorById(l.operator).initials }}</span>
                <span v-else class="bo-av sm empty" title="Unassigned" aria-label="Unassigned">?</span>
                <span class="bo-hint bo-rowflex" style="gap: 8px; flex-wrap: nowrap">
                  <span class="bo-rowflex" style="gap: 3px" :title="`${humanCount(l.id)} activities logged`" :aria-label="`${humanCount(l.id)} activities`"><svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true" style="width: 14px; height: 14px"><path d="M4 5h16v11H9l-5 4z" /></svg>{{ humanCount(l.id) }}</span>
                  <span :title="`Submitted ${fmtDate(l.submitted)}`">{{ ago(l.submitted) }}</span>
                </span>
              </div>
            </article>
            <div v-if="!byStage[s.id].length" class="bo-hint" style="text-align: center; padding: 16px 6px">Drop a lead here</div>
          </section>
        </div>

        <section v-else class="bo-card">
          <div class="bo-tablewrap">
            <table class="bo-table roomy dense">
              <thead>
                <tr>
                  <th>Brokerage</th>
                  <th class="bo-num">Agents · offices</th>
                  <th>Country</th>
                  <th><span class="bo-thtip">Stage <InfoTip text="New → Contacted → Quoted → Won, or Lost with a reason. A lead needs an operator before it can change stage." label="About stages" /></span></th>
                  <th>Operator</th>
                  <th>Last activity</th>
                  <th>Submitted</th>
                  <th class="bo-num">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="l in filtered" :key="l.id" class="click" @click="openLead(l.id)">
                  <td style="min-width: 170px"><div style="font-weight: 600">{{ l.brokerage }}</div><div class="bo-sub2">{{ name(l) }}</div></td>
                  <td class="bo-num nowrap">{{ l.agents }} · {{ l.offices }}</td>
                  <td class="nowrap"><span class="bo-cc">{{ l.country }}</span> <span class="bo-ellipsis" :title="countryByCode(l.country).name">{{ countryByCode(l.country).name }}</span></td>
                  <td class="nowrap"><span class="bo-pill" :class="tone(l.stage)">{{ stageById(l.stage).label }}</span><div v-if="l.lostReason" class="bo-sub2">{{ l.lostReason }}</div></td>
                  <td class="nowrap"><span v-if="l.operator" class="bo-rowflex" style="gap: 6px; flex-wrap: nowrap"><span class="bo-av sm">{{ operatorById(l.operator).initials }}</span>{{ operatorById(l.operator).name }}</span><span v-else class="bo-hint">Unassigned</span></td>
                  <td style="max-width: 190px; min-width: 140px">
                    <template v-if="store.lastActivity(l.id)"><div class="bo-sub2" style="color: var(--bo-text); margin: 0">{{ typeLabel(store.lastActivity(l.id).type) }} · {{ ago(store.lastActivity(l.id).at) }}</div><div class="bo-sub2 bo-clamp">{{ store.lastActivity(l.id).text }}</div></template>
                    <span v-else class="bo-hint">—</span>
                  </td>
                  <td class="nowrap">{{ fmtDate(l.submitted) }}</td>
                  <td class="bo-num nowrap" @click.stop>
                    <button v-if="!l.operator" class="bo-btn sm" @click="openAssign(l.id)">Assign</button>
                    <button v-else class="bo-btn sm" @click="openMove(l.id)">Move stage</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <!-- Activity outside the cards -->
      <aside class="bo-card bo-pad" aria-label="Recent activity">
        <div class="bo-between" style="align-items: center; margin-bottom: 6px">
          <h2 class="bo-h2 bo-thtip">Activity <InfoTip text="Latest calls, emails, meetings, notes and system events across the leads in this view." label="About the activity feed" align="right" /></h2>
          <select v-model="feedType" class="bo-in" aria-label="Filter activity" style="width: 130px; min-height: 32px; padding: 4px 8px">
            <option value="all">All</option>
            <option v-for="t in ACTIVITY_TYPES" :key="t.id" :value="t.id">{{ t.label }}s</option>
            <option value="system">System</option>
          </select>
        </div>
        <div class="bo-feed">
        <div v-for="a in feedShown" :key="a.id" class="bo-item click" role="button" tabindex="0" @click="openLead(a.leadId, 'activity')" @keydown.enter="openLead(a.leadId, 'activity')">
          <span class="bo-actic" :class="a.type"><svg v-if="typeIcon(a.type)" class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path :d="typeIcon(a.type)" /></svg><svg v-else class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v5l3 2" /><circle cx="12" cy="12" r="8" /></svg></span>
          <div style="flex: 1; min-width: 0">
            <div style="font-weight: 600; font-size: 13px">{{ store.lead(a.leadId).brokerage }}</div>
            <div class="bo-hint bo-clamp">{{ a.text }}</div>
            <div class="bo-hint">{{ typeLabel(a.type) }} · {{ a.by }}</div>
          </div>
          <div class="bo-hint" style="flex: none">{{ ago(a.at) }}</div>
        </div>
        </div>
        <div v-if="!feedShown.length" class="bo-empty" style="padding: 16px">No activity of this type.</div>
      </aside>
    </div>

    <!-- Lead drawer -->
    <template v-if="active">
      <div class="bo-scrim" @click="closeLead"></div>
      <aside class="bo-drawer" role="dialog" aria-modal="true" :aria-label="active.brokerage">
        <div class="bo-drawer-head">
          <div class="bo-between" style="align-items: center">
            <div class="bo-rowflex" style="gap: 10px">
              <span class="bo-mono" style="font-size: 13px; color: var(--bo-muted)">{{ active.id }}</span>
              <span class="bo-pill" :class="tone(active.stage)">{{ stageById(active.stage).label }}</span>
            </div>
            <button class="bo-iconbtn" aria-label="Close lead" @click="closeLead"><svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
          </div>
          <div>
            <h2 class="bo-h2" style="font-size: 20px">{{ active.brokerage }}</h2>
            <div class="bo-hint">{{ name(active) }} · {{ countryByCode(active.country).name }} · submitted {{ fmtDate(active.submitted) }}</div>
          </div>
          <div class="bo-rowflex">
            <span v-if="active.operator" class="bo-rowflex" style="gap: 6px"><span class="bo-av sm">{{ operatorById(active.operator).initials }}</span><span style="font-weight: 600">{{ operatorById(active.operator).name }}</span></span>
            <span v-else class="bo-hint">No operator yet</span>
            <span style="flex: 1"></span>
            <button class="bo-btn sm" @click="openAssign(active.id)">{{ active.operator ? 'Reassign' : 'Assign operator' }}</button>
            <button class="bo-btn sm pri" @click="openMove(active.id)">Move stage</button>
          </div>
          <div class="bo-tabs" role="tablist" aria-label="Lead sections">
            <button class="bo-tab" :class="{ on: tab === 'details' }" role="tab" :aria-selected="tab === 'details'" @click="tab = 'details'">Details</button>
            <button class="bo-tab" :class="{ on: tab === 'activity' }" role="tab" :aria-selected="tab === 'activity'" @click="tab = 'activity'">Activity <span class="n">{{ store.activitiesOf(active.id).length }}</span></button>
            <button class="bo-tab" :class="{ on: tab === 'audit' }" role="tab" :aria-selected="tab === 'audit'" @click="tab = 'audit'">Audit <span class="n">{{ store.auditOf(active.id).length }}</span></button>
          </div>
        </div>
        <div class="bo-drawer-body">
          <template v-if="tab === 'details'">
            <section class="bo-card bo-pad">
              <h3 class="bo-h3" style="margin-bottom: 6px">Contact</h3>
              <div class="bo-kv"><span>First name</span><span>{{ active.first }}</span></div>
              <div class="bo-kv"><span>Last name</span><span>{{ active.last }}</span></div>
              <div class="bo-kv"><span>Email address</span><span>{{ active.email }}</span></div>
              <div class="bo-kv"><span>Country</span><span><span class="bo-cc">{{ active.country }}</span> {{ countryByCode(active.country).name }}</span></div>
            </section>
            <section class="bo-card bo-pad">
              <h3 class="bo-h3" style="margin-bottom: 6px">Brokerage</h3>
              <div class="bo-kv"><span>Brokerage name</span><span>{{ active.brokerage }}</span></div>
              <div class="bo-kv"><span>Broker contact email</span><span>{{ active.brokerEmail }}</span></div>
              <div class="bo-kv"><span>Broker contact phone</span><span>{{ phone(active) }}</span></div>
              <div class="bo-kv"><span>Number of offices</span><span>{{ active.offices }}</span></div>
              <div class="bo-kv"><span>Number of agents</span><span>{{ active.agents }}</span></div>
            </section>
            <section class="bo-card bo-pad">
              <h3 class="bo-h3" style="margin-bottom: 6px">Request</h3>
              <div class="bo-kv"><span>Lead ID</span><span class="bo-mono" style="font-size: 13px">{{ active.id }}</span></div>
              <div class="bo-kv"><span>Source</span><span>{{ active.source }}</span></div>
              <div class="bo-kv"><span>Submitted</span><span>{{ fmtDateTime(active.submitted) }}</span></div>
              <div v-if="active.lostReason" class="bo-kv"><span>Lost reason</span><span>{{ active.lostReason }}</span></div>
            </section>
          </template>

          <template v-else-if="tab === 'activity'">
            <section class="bo-card bo-pad bo-stack" style="gap: 10px">
              <h3 class="bo-h3">Log activity</h3>
              <div class="bo-segs compact" role="group" aria-label="Activity type">
                <button v-for="t in ACTIVITY_TYPES" :key="t.id" class="bo-seg" :class="{ on: logType === t.id }" :aria-pressed="logType === t.id" @click="logType = t.id">{{ t.label }}</button>
              </div>
              <textarea v-model="logText" class="bo-in" :class="{ err: logErr }" :aria-invalid="logErr ? 'true' : undefined" aria-label="What happened" :placeholder="`What happened in this ${typeLabel(logType).toLowerCase()}?`" @input="logErr = ''"></textarea>
              <div v-if="logErr" class="bo-err" role="alert">{{ logErr }}</div>
              <div class="bo-between" style="align-items: center"><span class="bo-hint">Logged as Ops Admin · visible to operators only</span><button class="bo-btn sm pri" @click="saveLog">Log activity</button></div>
            </section>
            <section class="bo-card bo-pad">
              <h3 class="bo-h3" style="margin-bottom: 6px">History</h3>
              <div class="bo-tl">
                <div v-for="a in store.activitiesOf(active.id)" :key="a.id" class="bo-tl-item">
                  <span class="bo-tl-dot" :class="{ info: a.type === 'stage', ok: a.type === 'assign', warn: a.type === 'created' }"></span>
                  <span><strong>{{ typeLabel(a.type) }}</strong> · {{ a.text }}<span class="bo-hint" style="display: block">{{ a.by }}</span></span>
                  <span class="bo-hint nowrap">{{ fmtDateTime(a.at) }}</span>
                </div>
              </div>
            </section>
          </template>

          <template v-else>
            <section class="bo-card">
              <div class="bo-pad" style="padding-bottom: 6px"><h3 class="bo-h3 bo-thtip">Audit trail <InfoTip text="Every change to this lead with who made it, when, and the value before and after. Entries cannot be edited or deleted." label="About the audit trail" /></h3></div>
              <table class="bo-table">
                <thead><tr><th>When</th><th>Who</th><th>Change</th></tr></thead>
                <tbody>
                  <tr v-for="e in store.auditOf(active.id)" :key="e.id">
                    <td class="nowrap bo-hint" style="color: var(--bo-text)">{{ fmtDateTime(e.at) }}</td>
                    <td class="nowrap">{{ e.by }}</td>
                    <td>
                      <div style="font-weight: 600">{{ e.action }}</div>
                      <div v-if="e.from || e.to" class="bo-sub2"><span style="text-decoration: line-through">{{ e.from }}</span> → <strong style="color: var(--bo-text)">{{ e.to }}</strong></div>
                      <div v-if="e.detail" class="bo-sub2">{{ e.detail }}</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
          </template>
        </div>
      </aside>
    </template>

    <!-- Assign operator -->
    <BoDialog v-if="assignDlg" title="Assign operator" :description="`Assign an operator to ${store.lead(assignDlg.id).brokerage}${assignDlg.then ? ' before its stage can change' : ''}.`" @close="assignDlg = null">
      <label class="bo-lbl" for="dlg-op">Assigned operator <span class="req">*</span></label>
      <select id="dlg-op" v-model="assignTo" class="bo-in" :class="{ err: assignErr }" :aria-invalid="assignErr ? 'true' : undefined" @change="assignErr = ''">
        <option value="" disabled>Select an operator</option>
        <option v-for="o in OPERATORS" :key="o.id" :value="o.id">{{ o.name }}</option>
      </select>
      <div v-if="assignErr" class="bo-err" role="alert">{{ assignErr }}</div>
      <template #footer><button class="bo-btn" @click="assignDlg = null">Cancel</button><button class="bo-btn pri" @click="confirmAssign">Save</button></template>
    </BoDialog>

    <!-- Move stage -->
    <BoDialog v-if="moveDlg" title="Move stage" :description="`${store.lead(moveDlg.id).brokerage} is in ${stageById(store.lead(moveDlg.id).stage).label}.`" :destructive="moveTo === 'lost'" @close="moveDlg = null">
      <label class="bo-lbl" for="dlg-stage">New stage <span class="req">*</span></label>
      <select id="dlg-stage" v-model="moveTo" class="bo-in" :class="{ err: moveErr.stage }" :aria-invalid="moveErr.stage ? 'true' : undefined" @change="moveErr = {}">
        <option value="" disabled>Select a stage</option>
        <option v-for="s in STAGES" :key="s.id" :value="s.id" :disabled="s.id === store.lead(moveDlg.id).stage">{{ s.label }}</option>
      </select>
      <div v-if="moveErr.stage" class="bo-err" role="alert">{{ moveErr.stage }}</div>
      <template v-if="moveTo === 'lost'">
        <label class="bo-lbl" for="dlg-reason" style="margin-top: 12px">Lost reason <span class="req">*</span></label>
        <select id="dlg-reason" v-model="moveReason" class="bo-in" :class="{ err: moveErr.reason }" :aria-invalid="moveErr.reason ? 'true' : undefined" @change="moveErr = {}">
          <option value="" disabled>Select a reason</option>
          <option v-for="r in LOST_REASONS" :key="r" :value="r">{{ r }}</option>
        </select>
        <div v-if="moveErr.reason" class="bo-err" role="alert">{{ moveErr.reason }}</div>
      </template>
      <label class="bo-lbl" for="dlg-note" style="margin-top: 12px">Note</label>
      <textarea id="dlg-note" v-model="moveNote" class="bo-in" placeholder="Optional. Saved to the activity log and audit trail."></textarea>
      <template #footer><button class="bo-btn" @click="moveDlg = null">Cancel</button><button class="bo-btn" :class="moveTo === 'lost' ? 'destructive' : 'pri'" @click="confirmMove">{{ moveTo === 'lost' ? 'Mark as lost' : 'Move stage' }}</button></template>
    </BoDialog>

    <div class="bo-toastwrap" aria-live="polite">
      <div v-if="toast" class="bo-toast" :class="toast.tone"><strong>{{ toast.title }}</strong><span>{{ toast.msg }}</span><button class="bo-iconbtn sm" aria-label="Dismiss" @click="toast = null">×</button></div>
    </div>
  </div>
</template>
