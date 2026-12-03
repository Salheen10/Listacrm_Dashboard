<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useEnterpriseStore, blobs } from '../store/enterprise'
import {
  STAGES, OPEN_STAGES, stageById, OPERATORS, operatorById, COUNTRIES, countryByCode, SOURCES, linesTotals, productById, priceLabel, billingLabel, quoteSummary, quoteBilling,
  ACTIVITY_TYPES, TODO_TYPES, ICONS, SYSTEM_TYPES, LOST_REASONS, QUOTE_STATUS, INTERVALS, quoteTotals, FILE_RULES,
  ago, dueState, dueLabel, daysSince, fileSize, TODAY, NOW, addDays, closeState, closeLabel, valueShort, sumValues
} from '../data/enterprise'
import { downloadQuotePdf, samplePdf } from '../data/quoteExports'
import { download } from '../utils/exporters'
import { fmtDate, fmtDateTime, usd } from '../utils/format'
import InfoTip from '../components/InfoTip.vue'
import BoDialog from '../components/BoDialog.vue'
import PhoneText from '../components/PhoneText.vue'
import QuoteDialog from '../components/enterprise/QuoteDialog.vue'
import ScheduleDialog from '../components/enterprise/ScheduleDialog.vue'
import LeadCard from '../components/enterprise/LeadCard.vue'
import CreateLeadDialog from '../components/enterprise/CreateLeadDialog.vue'
import ProductLines from '../components/enterprise/ProductLines.vue'
import ActivitiesView from '../components/enterprise/ActivitiesView.vue'
import ViewSwitch from '../components/enterprise/ViewSwitch.vue'
import PriorityTag from '../components/enterprise/PriorityTag.vue'

const store = useEnterpriseStore()
const route = useRoute(), router = useRouter()
const CLIP = 'M16 7l-7.5 7.5a2 2 0 0 0 2.8 2.8L19 9.6a4 4 0 0 0-5.7-5.7L5.6 11.6a6 6 0 0 0 8.5 8.5L20 14'
const ACT_STATES = [['overdue', 'Overdue'], ['today', 'Due today'], ['planned', 'Planned'], ['none', 'No activity']]

/* ---------- View + filters ---------- */
const view = ref(['list', 'activities'].includes(route.query.view) ? route.query.view : 'kanban')
watch(view, v => router.replace({ query: { ...route.query, view: v } }))
const q = ref(''), operator = ref('all'), country = ref('all'), source = ref('all'), actState = ref('all')
const colFilter = ref({}) // { stageId: state } from the column activity bar
const hasFilters = computed(() => q.value || [operator, country, source, actState].some(r => r.value !== 'all') || Object.keys(colFilter.value).length)
const moreCount = computed(() => [country, source].filter(r => r.value !== 'all').length)
const showMore = ref(false)
const BOARD_HELP = [
  'Columns are stages; drag a card to move it (Undo appears after each move).',
  'Colored bar under each column: red overdue, orange due today, green planned, gray nothing planned. Click a color to show only those opportunities.',
  'On a card: tag = priority (High, Warm, Cold), round icon = next activity, 8d = days in this stage (red after 14), initials = owner, ? = no owner yet (click to assign).'
].join(String.fromCharCode(10))
const clearFilters = () => { q.value = ''; operator.value = country.value = source.value = actState.value = 'all'; colFilter.value = {} }
const name = l => `${l.first} ${l.last}`
const filtered = computed(() => store.leads.filter(l => {
  if (operator.value === 'unassigned' ? l.operator : operator.value !== 'all' && l.operator !== operator.value) return false
  if (country.value !== 'all' && l.country !== country.value) return false
  if (source.value !== 'all' && l.source !== source.value) return false
  if (actState.value !== 'all' && store.activityState(l.id) !== actState.value) return false
  const s = q.value.trim().toLowerCase()
  if (s && ![l.brokerage, name(l), l.email, l.brokerEmail, l.id].some(v => v.toLowerCase().includes(s))) return false
  return true
}).sort((a, b) => b.priority - a.priority || (a.submitted < b.submitted ? 1 : -1)))
const inStage = computed(() => Object.fromEntries(STAGES.map(s => [s.id, filtered.value.filter(l => l.stage === s.id)])))
const byStage = computed(() => Object.fromEntries(STAGES.map(s => [s.id, inStage.value[s.id].filter(l => !colFilter.value[s.id] || store.activityState(l.id) === colFilter.value[s.id])])))
const colBar = sid => { const ls = inStage.value[sid]; return ACT_STATES.map(([k, label]) => ({ k, label, n: ls.filter(l => store.activityState(l.id) === k).length })).filter(x => x.n) }
const toggleCol = (sid, k) => { const c = { ...colFilter.value }; if (c[sid] === k) delete c[sid]; else c[sid] = k; colFilter.value = c }
const valueSum = ls => sumValues(ls.map(l => store.valueOf(l.id)))
const stats = computed(() => STAGES.map(s => { const ls = store.leads.filter(l => l.stage === s.id); return { ...s, count: ls.length, value: valueSum(ls) } }))

/* ---------- Activity helpers ---------- */
const allTypes = [...ACTIVITY_TYPES, ...TODO_TYPES]
const typeLabel = t => (allTypes.find(a => a.id === t) || {}).label || SYSTEM_TYPES[t] || t
const typeIcon = t => (allTypes.find(a => a.id === t) || {}).icon || (t === 'quote' ? ICONS.quote : null)
const nextFor = id => store.nextTodo(id)
const fileById = id => store.files.find(f => f.id === id)

/* ---------- Toast ---------- */
const toast = ref(null); let tt
const say = (title, msg, tone = 'ok', action = null) => { toast.value = { title, msg, tone, action }; clearTimeout(tt); tt = setTimeout(() => (toast.value = null), action ? 8000 : 4500) }
const undoAction = (id, snap) => ({ label: 'Undo', run: () => { store.undoStage(id, snap); say('Move undone', `${store.lead(id).brokerage} is back in ${stageById(snap.lead.stage).label}.`) } })

/* ---------- Dialogs ---------- */
const assignDlg = ref(null), assignTo = ref(''), assignErr = ref('')
const openAssign = (id, then = null) => { assignDlg.value = { id, then }; assignTo.value = store.lead(id).operator || ''; assignErr.value = '' }
const confirmAssign = () => {
  if (!assignTo.value) { assignErr.value = 'Choose an owner.'; return }
  const { id, then } = assignDlg.value
  store.assign(id, assignTo.value); assignDlg.value = null
  say('Owner assigned', `${operatorById(assignTo.value).name} now owns ${store.lead(id).brokerage}.`)
  if (then) requestMove(id, then)
}
const moveDlg = ref(null), moveTo = ref(''), moveReason = ref(''), moveNote = ref(''), moveErr = ref({})
const openMove = (id, stage = '') => {
  const l = store.lead(id)
  if (!l.operator) return openAssign(id, stage || null)
  moveDlg.value = { id }; moveTo.value = stage && stage !== l.stage ? stage : ''; moveReason.value = ''; moveNote.value = ''; moveErr.value = {}
}
const handle = (id, r, stage, snap) => {
  if (r.ok) { say('Stage changed', `${store.lead(id).brokerage} moved to ${stageById(stage).label}.`, 'ok', snap ? undoAction(id, snap) : null); return true }
  if (r.code === 'operator') openAssign(id, stage)
  else if (r.code === 'sent') openSent(r.quoteId, stage)
  else if (r.code === 'quote') { say('Quotation needed', r.error, 'warn'); openQuote(id) }
  else if (r.code === 'won') openWon(id)
  else if (r.code === 'lost') openMove(id, 'lost')
  return false
}
const confirmMove = () => {
  const e = {}
  if (!moveTo.value) e.stage = 'Choose the new stage.'
  if (moveTo.value === 'lost' && !moveReason.value) e.reason = 'Choose why the opportunity was lost.'
  moveErr.value = e; if (Object.keys(e).length) return
  const { id } = moveDlg.value
  if (moveTo.value === 'won') { moveDlg.value = null; return openWon(id) }
  const snap = store.snapshot(id)
  const r = store.moveStage(id, moveTo.value, { reason: moveReason.value, note: moveNote.value.trim() })
  if (!r.ok && !r.code) { moveErr.value = { stage: r.error }; return }
  moveDlg.value = null; handle(id, r, moveTo.value, r.ok ? snap : null)
}
// Drag & drop, status bar and buttons: a dialog opens only when something is required.
const requestMove = (id, stage) => {
  const l = store.lead(id); if (!l || l.stage === stage) return
  if (!l.operator) return openAssign(id, stage)
  if (stage === 'lost') return openMove(id, 'lost')
  if (stage === 'won') return openWon(id)
  const snap = store.snapshot(id)
  const r = store.moveStage(id, stage)
  handle(id, r, stage, r.ok ? snap : null)
}
// Expected close date (drawer → Change)
const closeDlg = ref(null), closeDate = ref(''), closeErr = ref('')
const openClose = id => { closeDlg.value = { id }; closeDate.value = store.lead(id).expectedClose || addDays(TODAY, 30); closeErr.value = '' }
const confirmClose = () => {
  const r = store.setExpectedClose(closeDlg.value.id, closeDate.value)
  if (!r.ok) { closeErr.value = r.error; return }
  say('Expected close updated', `${store.lead(closeDlg.value.id).brokerage} · ${fmtDate(closeDate.value)}`); closeDlg.value = null
}
const dragId = ref(null), dropOn = ref(null)
const onDrop = s => { if (dragId.value) requestMove(dragId.value, s); dragId.value = null; dropOn.value = null }

const wonDlg = ref(null), wonQuote = ref(''), wonNote = ref(''), wonErr = ref('')
const openWon = id => {
  const l = store.lead(id)
  if (!l.operator) return openAssign(id, 'won')
  // The deal closes on the latest quotation (last created, uploaded or updated). No choice to make.
  const latest = store.latestQuote(id)
  if (!latest) { say('Quotation needed', 'An opportunity is won when the broker accepts a quotation. Create or upload one first.', 'warn'); return openQuote(id) }
  const older = store.quotesOf(id).filter(x => x.id !== latest.id && (x.status === 'sent' || x.status === 'draft'))
  wonDlg.value = { id, older }; wonQuote.value = latest.id; wonNote.value = ''; wonErr.value = '';
}
const wonPick = computed(() => (wonDlg.value && wonQuote.value ? store.quote(wonQuote.value) : null))
// Accepting an expired quotation is allowed (the broker may sign late) but is called out.
const wonExpired = computed(() => wonPick.value && wonPick.value.validUntil < TODAY)
const confirmWon = () => {
  if (!wonQuote.value) { wonErr.value = 'Create or upload a quotation first.'; return }
  const { id } = wonDlg.value
  const snap = store.snapshot(id)
  const r = store.moveStage(id, 'won', { quoteId: wonQuote.value, note: wonNote.value.trim() })
  if (!r.ok) { wonErr.value = r.error; return }
  const qid = wonQuote.value
  wonDlg.value = null
  if (r.ok) say('Opportunity won', `${store.lead(id).brokerage} accepted ${qid} · ${store.lead(id).seats} seats. Value ${valueShort(store.valueOf(id))}.`, 'ok', undoAction(id, snap))
}

const createDlg = ref(false)
const onCreated = id => { createDlg.value = false; say('Opportunity created', `${store.lead(id).brokerage} added to New.`); openLead(id) }
const productsDlg = ref(null), productsDraft = ref([]), productsErr = ref({})
const openProducts = id => { productsDlg.value = id; productsDraft.value = store.lead(id).products.map(x => ({ ...x })); productsErr.value = {} }
const saveProducts = () => {
  const r = store.setProducts(productsDlg.value, productsDraft.value.map(l => ({ ...l, qty: l.qty === '' ? NaN : l.qty })))
  if (!r.ok) { productsErr.value = r.errors; return }
  say('Products updated', `Value ${valueShort(store.valueOf(productsDlg.value))}.`); productsDlg.value = null
}
const quoteDlg = ref(null) // { leadId, quoteId }
const scheduleDlg = ref(null) // leadId
const openQuote = (leadId, quoteId = null) => { quoteDlg.value = { leadId, quoteId } }
const onQuoteSaved = ({ id }) => {
  const leadId = quoteDlg.value.leadId; quoteDlg.value = null
  say('Quotation saved', `${id} is a draft. Download it, send it to the broker yourself, then click Mark as sent.`, 'ok', { label: 'Download', run: () => downloadQuotePdf(store.quote(id), store.lead(leadId)) })
}
// Mark as sent: the quotation went to the broker outside Lista (no email from the Backoffice).
const sentDlg = ref(null), sentDate = ref(TODAY), sentNote = ref(''), sentErrs = ref({})
const openSent = (quoteId, then = null) => {
  const q = store.quote(quoteId)
  if (!store.lead(q.leadId).operator) { say('Owner needed', 'Assign an owner before marking a quotation as sent.', 'warn'); return openAssign(q.leadId, null) }
  sentDlg.value = { ...q, then }; sentDate.value = TODAY; sentNote.value = ''; sentErrs.value = {}
}
const confirmSent = () => {
  const q = sentDlg.value
  const r = store.markSent(q.id, { date: sentDate.value, note: sentNote.value })
  if (!r.ok) { sentErrs.value = r.errors; return }
  sentDlg.value = null
  // Opened from a stage move (e.g. Won/Lost → Quotation sent): finish that move too
  let moved = r.moved
  if (q.then && store.lead(q.leadId).stage !== q.then) moved = store.moveStage(q.leadId, q.then).ok
  say('Marked as sent', `${q.id}${moved ? ' · opportunity moved to Quotation sent' : ''}.`)
}
const doneDlg = ref(null), doneText = ref(''), doneDate = ref(TODAY), doneTime = ref(NOW.slice(11, 16)), doneFollow = ref(''), doneFollowTime = ref(''), doneFollowSum = ref(''), doneErrs = ref({})
const openDone = t => { doneDlg.value = t; doneText.value = ''; doneDate.value = TODAY; doneTime.value = NOW.slice(11, 16); doneFollow.value = ''; doneFollowTime.value = ''; doneFollowSum.value = `Follow up: ${t.summary}`; doneErrs.value = {} }
const clearDone = k => { if (doneErrs.value[k]) doneErrs.value = { ...doneErrs.value, [k]: '' } }
const confirmDone = () => {
  const t = doneDlg.value
  const r = store.completeTodo(t.id, doneText.value, { date: doneDate.value, time: doneTime.value, followUp: doneFollow.value, followTime: doneFollowTime.value, followUpSummary: doneFollow.value ? doneFollowSum.value : undefined })
  if (!r.ok) { doneErrs.value = r.errors; return }
  say('Activity done', `${t.summary}${doneFollow.value ? ` · follow-up ${dueLabel(doneFollow.value, doneFollowTime.value).toLowerCase()}` : ''}`); doneDlg.value = null
}
const quickDays = [['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7], ['In 2 weeks', 14]]

/* ---------- Lead drawer ---------- */
const activeId = ref(null)
const active = computed(() => (activeId.value ? store.lead(activeId.value) : null))
const tab = ref('details')
const openLead = (id, t = 'details') => { activeId.value = id; tab.value = t; logType.value = 'call'; logText.value = ''; logErrs.value = {}; logDate.value = TODAY; logTime.value = nowTime(); logFollow.value = ''; logFollowTime.value = ''; fileErrs.value = [] }
const closeLead = () => { activeId.value = null }
const logType = ref('call'), logText = ref(''), logBox = ref(null)
const nowTime = () => NOW.slice(11, 16)
const logDate = ref(TODAY), logTime = ref(nowTime()), logFollow = ref(''), logFollowTime = ref(''), logErrs = ref({})
const logErr = computed({ get: () => logErrs.value.text || '', set: v => { logErrs.value = { ...logErrs.value, text: v } } })
const clearLog = k => { if (logErrs.value[k]) logErrs.value = { ...logErrs.value, [k]: '' } }
const saveLog = () => {
  const r = store.logActivity(activeId.value, logType.value, logText.value, { date: logDate.value, time: logTime.value, followUp: logFollow.value, followTime: logFollowTime.value })
  if (!r.ok) { logErrs.value = r.errors; return }
  const f = logFollow.value, ft = logFollowTime.value
  logText.value = ''; logFollow.value = ''; logFollowTime.value = ''; logDate.value = TODAY; logTime.value = nowTime(); logErrs.value = {}
  say('Activity logged', `${typeLabel(logType.value)} added to ${active.value.brokerage}${f ? ` · follow-up ${dueLabel(f, ft).toLowerCase()}` : ''}.`)
}
const startNote = () => { tab.value = 'activity'; logType.value = 'note'; setTimeout(() => logBox.value && logBox.value.focus(), 0) }
const tone = s => stageById(s).tone
const PIPE = STAGES.filter(s => s.id !== 'lost')
const stepState = (l, s) => (l.stage === s.id ? 'on' : PIPE.findIndex(x => x.id === s.id) < PIPE.findIndex(x => x.id === l.stage) ? 'done' : '')
const stale = l => OPEN_STAGES.includes(l.stage) && daysSince(l.stageSince) > 14
const stageSentence = l => { const d = daysSince(l.stageSince), st = stageById(l.stage).label; if (l.stage === 'won') return `Won on ${fmtDate(l.stageSince)}`; if (l.stage === 'lost') return `Lost on ${fmtDate(l.stageSince)}`; return d === 0 ? `Moved to ${st} today` : `In ${st} for ${d} day${d === 1 ? '' : 's'}${d > 14 ? ' · stale' : ''}` }
// List view: stage menu anchored to the clicked pill (fixed, so the table's scroll box doesn't clip it)
const stageMenu = ref(null)
const openStageMenu = (id, e) => {
  if (stageMenu.value && stageMenu.value.id === id) { stageMenu.value = null; return }
  const r = e.currentTarget.getBoundingClientRect()
  stageMenu.value = { id, x: Math.min(r.left, window.innerWidth - 260), y: r.bottom + 6 }
}
const pickStage = s => { const id = stageMenu.value.id; stageMenu.value = null; requestMove(id, s) }
const stageRule = { new: 'Back to the start', contacted: 'Reached the broker', quote: 'Needs a sent quotation', won: 'Closes on the latest quotation', lost: 'A reason is required' }
// List view: row actions (three dots). Items depend on operator and stage; same rules as everywhere else.
const actMenu = ref(null)
const openActMenu = (id, e) => {
  if (actMenu.value && actMenu.value.id === id) { actMenu.value = null; return }
  stageMenu.value = null
  const r = e.currentTarget.getBoundingClientRect()
  const W = 200, H = 44 + actItems(id).length * 36
  const below = r.bottom + 6 + H <= window.innerHeight
  actMenu.value = { id, x: Math.max(8, Math.min(r.right - W, window.innerWidth - W - 8)), y: below ? r.bottom + 6 : Math.max(8, r.top - H - 6) }
}
const actItems = id => {
  const l = store.lead(id), open = OPEN_STAGES.includes(l.stage)
  return [
    { k: 'open', label: 'Open opportunity' },
    { k: 'assign', label: l.operator ? 'Reassign owner' : 'Assign owner' },
    open && { k: 'quote', label: 'New quotation' }
  ].filter(Boolean)
}
const runAct = (k, ev) => {
  const id = actMenu.value.id; actMenu.value = null
  if (k === 'open') openLead(id)
  else if (k === 'assign') openAssign(id)
  else if (k === 'stage') { const btn = [...document.querySelectorAll('.bo-table tbody tr')].find(r => r.textContent.includes(store.lead(id).brokerage))?.querySelector('.bo-stagebtn'); if (btn) openStageMenu(id, { currentTarget: btn }); else openMove(id) }
  else if (k === 'quote') openQuote(id)
  else if (k === 'schedule') scheduleDlg.value = id
  else if (k === 'log') { openLead(id, 'activity'); setTimeout(() => logBox.value && logBox.value.focus(), 50) }
  else if (k === 'won') openWon(id)
  else if (k === 'lost') requestMove(id, 'lost')
}
const onDocClick = e => {
  if (stageMenu.value && !e.target.closest('.bo-stagebtn, .bo-stagemenu, .bo-actmenu')) stageMenu.value = null
  if (actMenu.value && !e.target.closest('.bo-kebab, .bo-actmenu')) actMenu.value = null
}
const closeMenu = () => { stageMenu.value = null; actMenu.value = null }
const onEsc = e => { if (e.key === 'Escape') { stageMenu.value = null; actMenu.value = null } }
onMounted(() => { window.addEventListener('click', onDocClick); window.addEventListener('scroll', closeMenu, true); window.addEventListener('keydown', onEsc) })
onBeforeUnmount(() => { window.removeEventListener('click', onDocClick); window.removeEventListener('scroll', closeMenu, true); window.removeEventListener('keydown', onEsc) })

/* ---------- Files ---------- */
const fileInput = ref(null), fileErrs = ref([]), dragFiles = ref(false)
const addFiles = list => { const r = store.addFiles(activeId.value, [...list]); fileErrs.value = r.errors; if (r.added) say('Files attached', `${r.added} file${r.added > 1 ? 's' : ''} added to ${active.value.brokerage}.`) }
const onPick = e => { addFiles(e.target.files); e.target.value = '' }
const onDropFiles = e => { dragFiles.value = false; addFiles(e.dataTransfer.files) }
const kindLabel = { quote: 'Quotation', email: 'Email attachment', upload: 'Uploaded' }
const ext = n => (n.split('.').pop() || '').toLowerCase()
const openFile = f => {
  const l = store.lead(f.leadId)
  if (f.kind === 'quote') return downloadQuotePdf(store.quote(f.quoteId), l)
  const b = blobs.get(f.id)
  download(f.name, b || samplePdf(f.name, l))
}
</script>

<template>
  <div class="bo-page">
    <div class="bo-between" style="align-items: flex-end">
      <div style="flex: 1 1 320px">
        <h1 class="bo-h1">Enterprise &amp; sales</h1>
        <div class="bo-sub">Requests from the Enterprise plan form, from first contact to quotation, won or lost.</div>
      </div>
      <button class="bo-btn pri" @click="createDlg = true">+ New opportunity</button>
    </div>

    <!-- Stage stats -->
    <section class="bo-grid-5" aria-label="Opportunities by stage">
      <div v-for="s in stats" :key="s.id" class="bo-card bo-stat bo-accent" :class="'acc-' + s.accent">
        <div class="bo-kpi-label bo-thtip">{{ s.label }} <InfoTip :text="s.help" :label="`About the ${s.label} stage`" :align="s.id === 'lost' ? 'right' : 'left'" /></div>
        <div class="bo-kpi-value sm">{{ s.count }}</div>
        <div class="bo-hint">{{ valueShort(s.value) }} {{ s.id === 'won' ? 'won' : s.id === 'lost' ? 'lost' : 'in value' }}</div>
      </div>
    </section>

    <!-- Activities: everything planned and done, across customers -->
    <ActivitiesView v-if="view === 'activities'" @open="id => openLead(id, 'activity')" @done="openDone" @schedule="c => (scheduleDlg = c.leadId || { customer: c.customer })">
      <template #switch><ViewSwitch v-model="view" /></template>
    </ActivitiesView>

    <template v-else>
    <!-- Toolbar -->
    <section class="bo-card bo-pad bo-stack" style="gap: 12px">
      <div class="bo-between" style="align-items: center">
        <ViewSwitch v-model="view" />
        <div class="bo-rowflex" style="gap: 10px">
          <span class="bo-hint">{{ filtered.length }} of {{ store.leads.length }} opportunities</span>
          <span class="bo-thtip bo-hint">How to read the board <InfoTip :text="BOARD_HELP" label="How to read the board" align="right" /></span>
        </div>
      </div>
      <div class="bo-filters">
        <div class="bo-fsearch">
          <label class="bo-flabel" for="ent-q">Search</label>
          <input id="ent-q" v-model="q" class="bo-in" type="search" placeholder="Customer, contact, email or opportunity ID" />
        </div>
        <div>
          <label class="bo-flabel" for="ent-op">Owner</label>
          <select id="ent-op" v-model="operator" class="bo-in">
            <option value="all">All owners</option><option value="unassigned">Unassigned</option>
            <option v-for="o in OPERATORS" :key="o.id" :value="o.id">{{ o.name }}</option>
          </select>
        </div>
        <div>
          <label class="bo-flabel" for="ent-act">Activities</label>
          <select id="ent-act" v-model="actState" class="bo-in">
            <option value="all">All</option>
            <option v-for="[k, l] in ACT_STATES" :key="k" :value="k">{{ l }}</option>
          </select>
        </div>
        <template v-if="showMore">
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
        </template>
        <div class="bo-factions">
          <button class="bo-btn" :aria-expanded="showMore" @click="showMore = !showMore">{{ showMore ? 'Fewer filters' : 'More filters' }}<span v-if="!showMore && moreCount" class="bo-count">{{ moreCount }}</span></button>
          <button class="bo-btn" :disabled="!hasFilters" @click="clearFilters">Clear filters</button>
        </div>
      </div>
    </section>

    <div class="bo-stack" style="gap: 16px">
      <div>
        <div v-if="!filtered.length" class="bo-card bo-empty">
          <div style="font-weight: 600; color: var(--bo-text)">No opportunities match these filters.</div>
          <div style="margin: 4px 0 12px">Try another owner, country or activity state.</div>
          <button class="bo-btn" @click="clearFilters">Clear filters</button>
        </div>

        <!-- Kanban -->
        <div v-else-if="view === 'kanban'" class="bo-board" aria-label="Pipeline">
          <section
            v-for="s in STAGES" :key="s.id" class="bo-kcol" :class="{ drop: dropOn === s.id }" :aria-label="`${s.label} column`"
            @dragover.prevent="dropOn = s.id" @dragleave="dropOn = dropOn === s.id ? null : dropOn" @drop.prevent="onDrop(s.id)"
          >
            <header class="bo-stack" style="gap: 6px">
              <div class="bo-kcol-head">
                <div><strong>{{ s.label }}</strong> <span class="bo-hint">· {{ byStage[s.id].length }}</span></div>
                <span class="bo-rowflex" style="gap: 6px; flex-wrap: nowrap"><span class="bo-kcol-sum" :title="'Value of the opportunities in this column'">{{ valueShort(valueSum(byStage[s.id])) }}</span><button v-if="s.id === 'new'" class="bo-iconbtn sm bo-kadd" aria-label="New opportunity" title="New opportunity" @click="createDlg = true">+</button></span>
              </div>
              <div class="bo-actbar" :class="{ filtered: colFilter[s.id] }" role="group" :aria-label="`${s.label}: filter by activity`">
                <button v-for="b in colBar(s.id)" :key="b.k" :class="[b.k, { sel: colFilter[s.id] === b.k }]" :style="{ flex: b.n }" :title="`${b.label}: ${b.n}. Click to show only these.`" :aria-label="`${b.label}: ${b.n}`" :aria-pressed="colFilter[s.id] === b.k" @click="toggleCol(s.id, b.k)"></button>
              </div>
            </header>
            <LeadCard
              v-for="l in byStage[s.id]" :key="l.id" :lead="l"
              @open="t => openLead(l.id, t)" @schedule="scheduleDlg = l.id" @assign="openAssign(l.id)"
              @dragstart="dragId = l.id" @dragend="dragId = null; dropOn = null"
            />
            <div v-if="!byStage[s.id].length" class="bo-hint" style="text-align: center; padding: 16px 6px">{{ colFilter[s.id] ? 'No opportunities in this activity state' : 'Drop an opportunity here' }}</div>
          </section>
        </div>

        <!-- List -->
        <section v-else class="bo-card">
          <div class="bo-tablewrap">
            <table class="bo-table roomy dense">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th class="bo-num">Seats</th>
                  <th class="bo-num"><span class="bo-thtip">Value <InfoTip text="From the latest live quotation, with its billing period (/mo or /yr). Without one: the opportunity's products at list price." label="About value" /></span></th>
                  <th>Stage</th>
                  <th>Expected close</th>
                  <th>Owner</th>
                  <th>Next activity</th>
                  <th>Priority</th>
                  <th class="bo-num">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="l in filtered" :key="l.id" class="click" @click="openLead(l.id)">
                  <td style="min-width: 190px; max-width: 240px"><div class="bo-1line" style="font-weight: 600" :title="l.brokerage">{{ l.brokerage }}</div><div class="bo-sub2"><span class="bo-cc" :title="countryByCode(l.country).name">{{ l.country }}</span> {{ name(l) }}</div></td>
                  <td class="bo-num nowrap">{{ l.seats }}</td>
                  <td class="bo-num nowrap" style="font-weight: 600">{{ valueShort(store.valueOf(l.id)) }}</td>
                  <td class="nowrap" @click.stop>
                    <button class="bo-stagebtn" :style="l.lostReason ? 'margin: -4px 0' : null" :aria-haspopup="'menu'" :aria-expanded="stageMenu && stageMenu.id === l.id" :aria-label="`Stage: ${stageById(l.stage).label}. Change stage`" @click="openStageMenu(l.id, $event)">
                      <span class="bo-pill" :class="tone(l.stage)">{{ stageById(l.stage).label }}</span>
                      <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                    </button>
                    <div v-if="l.lostReason" class="bo-sub2 bo-1line" style="line-height: 15px; max-width: 160px" :title="l.lostReason">{{ l.lostReason }}</div>
                  </td>
                  <td class="nowrap"><span v-if="l.expectedClose" class="bo-close" :class="closeState(l)">{{ closeLabel(l) }}</span><span v-else class="bo-hint">—</span></td>
                  <td class="nowrap"><span v-if="l.operator" class="bo-rowflex" style="gap: 6px; flex-wrap: nowrap"><span class="bo-av sm">{{ operatorById(l.operator).initials }}</span>{{ operatorById(l.operator).name }}</span><span v-else class="bo-hint">Unassigned</span></td>
                  <td style="max-width: 240px; min-width: 180px" @click.stop>
                    <div class="bo-rowflex" style="gap: 8px; flex-wrap: nowrap; align-items: flex-start">
                      <button class="bo-due" :class="store.activityState(l.id)" :title="nextFor(l.id) ? 'Open planned activities' : 'Schedule an activity'" :aria-label="nextFor(l.id) ? `Next activity ${dueLabel(nextFor(l.id).due, nextFor(l.id).time)}. Open` : 'Schedule an activity'" @click="nextFor(l.id) ? openLead(l.id, 'activity') : OPEN_STAGES.includes(l.stage) && (scheduleDlg = l.id)">
                        <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path :d="nextFor(l.id) ? typeIcon(nextFor(l.id).type) : 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'" /></svg>
                      </button>
                      <span v-if="nextFor(l.id)" style="min-width: 0"><span class="bo-sub2 bo-duetext" :class="dueState(nextFor(l.id).due, nextFor(l.id).time)" style="margin: 0; display: block">{{ typeLabel(nextFor(l.id).type) }} · {{ dueLabel(nextFor(l.id).due, nextFor(l.id).time) }}</span><span class="bo-sub2 bo-1line" :title="nextFor(l.id).summary">{{ nextFor(l.id).summary }}</span></span>
                      <button v-else-if="OPEN_STAGES.includes(l.stage)" class="bo-link" style="font-size: 12px; margin-top: 3px" @click="scheduleDlg = l.id">Schedule</button>
                      <span v-else class="bo-hint" style="margin-top: 3px">Closed</span>
                    </div>
                  </td>
                  <td @click.stop><PriorityTag :value="l.priority" @set="v => store.setPriority(l.id, v)" /></td>
                  <td class="bo-num nowrap" @click.stop>
                    <button class="bo-iconbtn bo-kebab" :aria-label="`Actions for ${l.brokerage}`" aria-haspopup="menu" :aria-expanded="actMenu && actMenu.id === l.id" @click="openActMenu(l.id, $event)">
                      <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" /></svg>
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

    </div>
    </template>

    <!-- Lead form (drawer) -->
    <template v-if="active">
      <div class="bo-scrim" @click="closeLead"></div>
      <aside class="bo-drawer wide" role="dialog" aria-modal="true" :aria-label="active.brokerage">
        <div class="bo-drawer-head">
          <div class="bo-between" style="align-items: center">
            <span class="bo-hint">Enterprise request · <span class="bo-mono">{{ active.id }}</span></span>
            <button class="bo-iconbtn" aria-label="Close opportunity" @click="closeLead"><svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
          </div>
          <div class="bo-between" style="align-items: flex-start; gap: 16px; flex-wrap: nowrap">
            <div style="min-width: 0">
              <h2 class="bo-h2" style="font-size: 20px">{{ active.brokerage }}</h2>
              <div class="bo-hint">{{ name(active) }} · {{ countryByCode(active.country).name }} · submitted {{ fmtDate(active.submitted) }}</div>
            </div>
            <div class="bo-lh-field" style="align-items: flex-end">
              <span class="bo-lh-label">Priority</span>
              <PriorityTag :value="active.priority" @set="v => store.setPriority(active.id, v)" />
            </div>
          </div>

          <!-- Stage: stepper (done ✓ · current · next) + a plain sentence for time in stage -->
          <section class="bo-lh-stage" aria-label="Stage">
            <div class="bo-between" style="align-items: baseline">
              <span class="bo-lh-label">Stage</span>
              <span class="bo-hint">{{ stageSentence(active) }}</span>
            </div>
            <ol class="bo-stepper" :class="{ closed: !OPEN_STAGES.includes(active.stage) }">
              <li v-for="(s, i) in PIPE" :key="s.id" :class="[stepState(active, s) || 'next', s.id]">
                <button :disabled="active.stage === s.id || active.stage === 'lost' && s.id !== 'won' && false" :aria-current="active.stage === s.id ? 'step' : undefined" :title="active.stage === s.id ? 'Current stage' : `Move to ${s.label}`" @click="requestMove(active.id, s.id)">
                  <span class="bo-stepdot"><svg v-if="stepState(active, s) === 'done'" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l4 4 10-10" /></svg><template v-else>{{ i + 1 }}</template></span>
                  <span class="bo-steplabel">{{ s.label }}</span>
                </button>
              </li>
            </ol>
            <div v-if="active.stage === 'lost'" class="bo-err" style="margin-top: 2px">Closed as lost · {{ active.lostReason }}</div>
          </section>

          <div class="bo-lh-facts">
            <div class="bo-lh-field">
              <span class="bo-lh-label">Owner</span>
              <span class="bo-rowflex" style="gap: 6px; flex-wrap: nowrap">
                <template v-if="active.operator"><span class="bo-av sm">{{ operatorById(active.operator).initials }}</span><strong>{{ operatorById(active.operator).name }}</strong></template>
                <span v-else class="bo-hint">Unassigned</span>
                <button class="bo-link" @click="openAssign(active.id)">{{ active.operator ? 'Change' : 'Assign' }}</button>
              </span>
            </div>
            <div class="bo-lh-field">
              <span class="bo-lh-label">Next activity</span>
              <span v-if="nextFor(active.id)" class="bo-duetext" :class="dueState(nextFor(active.id).due, nextFor(active.id).time)">{{ typeLabel(nextFor(active.id).type) }} · {{ dueLabel(nextFor(active.id).due, nextFor(active.id).time) }}</span>
              <button v-else-if="OPEN_STAGES.includes(active.stage)" class="bo-link" style="align-self: flex-start" @click="scheduleDlg = active.id">Schedule one</button>
              <span v-else class="bo-hint">—</span>
            </div>
            <div class="bo-lh-field">
              <span class="bo-lh-label">Expected close</span>
              <span class="bo-rowflex" style="gap: 6px; flex-wrap: nowrap">
                <strong class="bo-close" :class="closeState(active)" style="font-size: 14px">{{ active.expectedClose ? fmtDate(active.expectedClose) : '—' }}</strong>
                <button v-if="OPEN_STAGES.includes(active.stage)" class="bo-link" @click="openClose(active.id)">Change</button>
              </span>
            </div>
            <div class="bo-lh-field">
              <span class="bo-lh-label">Value</span>
              <strong>{{ valueShort(store.valueOf(active.id)) }}</strong>
            </div>
          </div>

          <div class="bo-rowflex" style="gap: 8px">
            <template v-if="OPEN_STAGES.includes(active.stage)">
              <button class="bo-btn sm pri" @click="openQuote(active.id)">New quotation</button>
              <button class="bo-btn sm" @click="scheduleDlg = active.id">Schedule activity</button>
            </template>
            <span style="flex: 1"></span>
            <template v-if="OPEN_STAGES.includes(active.stage)">
              <button class="bo-btn sm" @click="openWon(active.id)">Mark won</button>
              <button class="bo-btn sm bo-dangertext" @click="requestMove(active.id, 'lost')">Mark lost</button>
            </template>
          </div>
          <div class="bo-tabs" role="tablist" aria-label="Opportunity sections">
            <button class="bo-tab" :class="{ on: tab === 'details' }" role="tab" :aria-selected="tab === 'details'" @click="tab = 'details'">Details</button>
            <button class="bo-tab" :class="{ on: tab === 'quotes' }" role="tab" :aria-selected="tab === 'quotes'" @click="tab = 'quotes'">Quotations <span class="n">{{ store.quotesOf(active.id).length }}</span></button>
            <button class="bo-tab" :class="{ on: tab === 'activity' }" role="tab" :aria-selected="tab === 'activity'" @click="tab = 'activity'">Activity <span class="n">{{ store.todosOf(active.id).length ? store.todosOf(active.id).length + ' planned' : store.activitiesOf(active.id).length }}</span></button>
            <button class="bo-tab" :class="{ on: tab === 'files' }" role="tab" :aria-selected="tab === 'files'" @click="tab = 'files'">Files <span class="n">{{ store.filesOf(active.id).length }}</span></button>
            <button class="bo-tab" :class="{ on: tab === 'audit' }" role="tab" :aria-selected="tab === 'audit'" @click="tab = 'audit'">Audit <span class="n">{{ store.auditOf(active.id).length }}</span></button>
          </div>
        </div>

        <div class="bo-drawer-body">
          <!-- Details -->
          <template v-if="tab === 'details'">
            <section class="bo-card bo-pad">
              <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px">
                <div><div class="bo-kpi-label">Seats</div><div class="bo-kpi-value sm">{{ active.seats }}</div></div>
                <div><div class="bo-kpi-label">Agents</div><div class="bo-kpi-value sm">{{ active.agents }}</div></div>
                <div><div class="bo-kpi-label">Offices</div><div class="bo-kpi-value sm">{{ active.offices }}</div></div>
              </div>
              </section>
            <section class="bo-card bo-pad">
              <div class="bo-between" style="align-items: center; margin-bottom: 6px">
                <h3 class="bo-h3">Products</h3>
                <button v-if="OPEN_STAGES.includes(active.stage)" class="bo-btn sm" @click="openProducts(active.id)">Edit products</button>
              </div>
              <table class="bo-table dense">
                <thead><tr><th>Product</th><th>Billing</th><th class="bo-num">Qty</th><th class="bo-num">Unit price</th><th class="bo-num">Amount</th></tr></thead>
                <tbody>
                  <tr v-for="ln in linesTotals(active.products).lines" :key="ln.id"><td><div style="font-weight: 600">{{ ln.desc }}</div><div class="bo-sub2">{{ ln.detail.split(' · ')[1] }}</div></td><td>{{ INTERVALS[ln.interval].label }}</td><td class="bo-num">{{ ln.qty }}</td><td class="bo-num nowrap">{{ usd(ln.unit) }} / {{ ln.per === 'year' ? 'yr' : 'mo' }}</td><td class="bo-num" style="font-weight: 600">{{ usd(ln.amount) }}</td></tr>
                </tbody>
              </table>
              <div class="bo-between" style="margin-top: 8px"><span class="bo-hint">{{ active.seats }} seats · list price</span><strong>{{ priceLabel(linesTotals(active.products), usd) }}</strong></div>
            </section>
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
              <div class="bo-kv"><span>Broker contact phone</span><span><PhoneText :country="active.phoneCountry || active.country" :number="active.phone" /></span></div>
              <div class="bo-kv"><span>Number of offices</span><span>{{ active.offices }}</span></div>
              <div class="bo-kv"><span>Number of agents</span><span>{{ active.agents }}</span></div>
            </section>
            <section class="bo-card bo-pad">
              <h3 class="bo-h3" style="margin-bottom: 6px">Request</h3>
              <div class="bo-kv"><span>Opportunity ID</span><span class="bo-mono" style="font-size: 13px">{{ active.id }}</span></div>
              <div class="bo-kv"><span>Source</span><span>{{ active.source }}</span></div>
              <div class="bo-kv"><span>Submitted</span><span>{{ fmtDateTime(active.submitted) }}</span></div>
              <div class="bo-kv"><span>In stage since</span><span>{{ fmtDateTime(active.stageSince) }}</span></div>
              <div v-if="active.lostReason" class="bo-kv"><span>Lost reason</span><span>{{ active.lostReason }}</span></div>
            </section>
          </template>

          <!-- Quotations -->
          <template v-else-if="tab === 'quotes'">
            <div class="bo-between" style="align-items: center">
              <div class="bo-hint">Build a quotation here or upload your own file. Download it, send it to the broker yourself, then click Mark as sent: the opportunity moves to Quotation sent.</div>
              <button v-if="OPEN_STAGES.includes(active.stage)" class="bo-btn sm pri" @click="openQuote(active.id)">New quotation</button>
            </div>
            <section v-for="qq in store.quotesOf(active.id)" :key="qq.id" class="bo-card bo-pad bo-stack" style="gap: 8px">
              <div class="bo-between" style="align-items: center">
                <div class="bo-rowflex" style="gap: 8px"><strong class="bo-mono" style="font-size: 14px">{{ qq.id }}</strong><span class="bo-pill" :class="QUOTE_STATUS[qq.status].tone">{{ QUOTE_STATUS[qq.status].label }}</span></div>
                <strong style="font-size: 15px">{{ priceLabel(quoteTotals(qq), usd) }}</strong>
              </div>
              <div class="bo-hint">{{ quoteSummary(qq) }}<template v-if="quoteTotals(qq).discount"> · {{ priceLabel({ monthly: { total: quoteTotals(qq).monthly.discount }, annual: { total: quoteTotals(qq).annual.discount } }, usd) }} discount</template> · {{ priceLabel(quoteTotals(qq), usd) }} · valid until {{ fmtDate(qq.validUntil) }}</div>
              <div v-if="qq.source === 'upload'" class="bo-hint">Uploaded file · <strong style="color: var(--bo-text)">{{ qq.doc.name }}</strong> · {{ fileSize(qq.doc.size) }}</div>
              <div class="bo-hint"><template v-if="qq.sentAt">Marked as sent · {{ fmtDate(qq.sentAt) }}<template v-if="qq.sentNote"> · {{ qq.sentNote }}</template></template><template v-else>Created {{ fmtDateTime(qq.createdAt) }} · not sent yet</template><template v-if="qq.acceptedAt"> · accepted {{ fmtDateTime(qq.acceptedAt) }}</template></div>
              <div class="bo-rowflex" style="gap: 8px">
                <button class="bo-btn sm" @click="downloadQuotePdf(qq, active)">{{ qq.source === 'upload' ? 'Download file' : 'Download PDF' }}</button>
                <template v-if="qq.status === 'draft'"><button class="bo-btn sm" @click="openQuote(active.id, qq.id)">Edit</button><button v-if="OPEN_STAGES.includes(active.stage)" class="bo-btn sm pri" @click="openSent(qq.id)">Mark as sent</button></template>
                <button v-if="OPEN_STAGES.includes(active.stage) && store.latestQuote(active.id)?.id === qq.id" class="bo-btn sm" @click="openWon(active.id)">Mark as won</button>
              </div>
            </section>
            <div v-if="!store.quotesOf(active.id).length" class="bo-card bo-empty">
              <div style="font-weight: 600; color: var(--bo-text)">No quotation yet.</div>
              <div style="margin: 4px 0 12px">Build it from the opportunity's products or upload your own file, then download it and send it to the broker.</div>
              <button v-if="OPEN_STAGES.includes(active.stage)" class="bo-btn pri" @click="openQuote(active.id)">New quotation</button>
            </div>
          </template>

          <!-- Activity -->
          <template v-else-if="tab === 'activity'">
            <div class="bo-rowflex" style="gap: 8px">
              <button class="bo-btn sm" @click="startNote">Log note</button>
              <button v-if="OPEN_STAGES.includes(active.stage)" class="bo-btn sm" @click="scheduleDlg = active.id">Schedule activity</button>
            </div>
            <section class="bo-card bo-pad">
              <h3 class="bo-h3" style="margin-bottom: 4px">Planned activities</h3>
              <div v-for="t in store.todosOf(active.id)" :key="t.id" class="bo-todo">
                <span class="bo-due" :class="dueState(t.due, t.time)"><svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path :d="typeIcon(t.type)" /></svg></span>
                <div style="min-width: 0">
                  <div style="font-weight: 600; font-size: 14px">{{ t.summary }}</div>
                  <div class="bo-hint"><span class="bo-duetext" :class="dueState(t.due, t.time)">{{ dueLabel(t.due, t.time) }}</span> · {{ typeLabel(t.type) }} · {{ fmtDate(t.due) }}{{ t.time ? ' ' + t.time : '' }} · {{ t.assignee ? operatorById(t.assignee).name : 'Unassigned' }}</div>
                </div>
                <div class="bo-rowflex" style="gap: 6px; flex-wrap: nowrap">
                  <button class="bo-btn sm" @click="openDone(t)">Mark done</button>
                  <button class="bo-iconbtn sm" :aria-label="`Cancel ${t.summary}`" title="Cancel" @click="store.cancelTodo(t.id); say('Activity cancelled', t.summary)">×</button>
                </div>
              </div>
              <div v-if="!store.todosOf(active.id).length" class="bo-hint" style="padding: 10px 0; text-align: center">Nothing planned.<button v-if="OPEN_STAGES.includes(active.stage)" class="bo-link" style="margin-left: 6px" @click="scheduleDlg = active.id">Schedule the next step</button></div>
            </section>
            <section class="bo-card bo-pad bo-stack" style="gap: 10px">
              <h3 class="bo-h3">Log activity</h3>
              <div class="bo-segs compact" role="group" aria-label="Activity type">
                <button v-for="t in ACTIVITY_TYPES" :key="t.id" class="bo-seg" :class="{ on: logType === t.id }" :aria-pressed="logType === t.id" @click="logType = t.id">{{ t.label }}</button>
              </div>
              <div class="bo-form2">
                <div>
                  <label class="bo-lbl" for="log-date">Activity date <span class="req">*</span></label>
                  <input id="log-date" v-model="logDate" class="bo-in" :class="{ err: logErrs.date }" type="date" :max="TODAY" :min="active.submitted.slice(0, 10)" :aria-invalid="logErrs.date ? 'true' : undefined" @input="clearLog('date'); clearLog('time')" />
                  <div v-if="logErrs.date" class="bo-err" role="alert">{{ logErrs.date }}</div>
                </div>
                <div>
                  <label class="bo-lbl" for="log-time">Activity time <span class="req">*</span></label>
                  <input id="log-time" v-model="logTime" class="bo-in" :class="{ err: logErrs.time }" type="time" :aria-invalid="logErrs.time ? 'true' : undefined" @input="clearLog('time')" />
                  <div v-if="logErrs.time" class="bo-err" role="alert">{{ logErrs.time }}</div>
                </div>
                <div>
                  <label class="bo-lbl" for="log-follow">Follow-up date</label>
                  <input id="log-follow" v-model="logFollow" class="bo-in" :class="{ err: logErrs.followUp }" type="date" :min="TODAY" :disabled="!OPEN_STAGES.includes(active.stage)" :aria-invalid="logErrs.followUp ? 'true' : undefined" @input="clearLog('followUp')" />
                  <div v-if="logErrs.followUp" class="bo-err" role="alert">{{ logErrs.followUp }}</div>
                </div>
                <div>
                  <label class="bo-lbl" for="log-ftime">Follow-up time</label>
                  <input id="log-ftime" v-model="logFollowTime" class="bo-in" type="time" :disabled="!OPEN_STAGES.includes(active.stage)" @input="clearLog('followUp')" />
                </div>
              </div>
              <div v-if="OPEN_STAGES.includes(active.stage)" class="bo-rowflex" style="gap: 6px; margin-top: -4px">
                <span class="bo-hint">Follow up</span>
                <button v-for="[l, d] in quickDays" :key="l" type="button" class="bo-btn sm" :class="{ pri: logFollow === addDays(TODAY, d) }" @click="logFollow = logFollow === addDays(TODAY, d) ? '' : addDays(TODAY, d); clearLog('followUp')">{{ l }}</button>
                <span v-if="logFollow" class="bo-hint">· schedules a {{ typeLabel(logType === 'note' ? 'todo' : logType).toLowerCase() }} {{ dueLabel(logFollow, logFollowTime).toLowerCase() }}</span>
              </div>
              <div>
                <label class="bo-lbl" for="log-notes">Notes</label>
                <textarea id="log-notes" ref="logBox" v-model="logText" class="bo-in" rows="4" :placeholder="`Add details about this ${typeLabel(logType).toLowerCase()} …`"></textarea>
              </div>
              <div class="bo-between" style="align-items: center"><span class="bo-hint">Logged as Ops Admin · visible to operators only</span><button class="bo-btn sm pri" @click="saveLog">Log activity</button></div>
            </section>
            <section class="bo-card bo-pad">
              <h3 class="bo-h3" style="margin-bottom: 6px">History</h3>
              <div class="bo-tl">
                <div v-for="a in store.activitiesOf(active.id)" :key="a.id" class="bo-tl-item">
                  <span class="bo-tl-dot" :class="{ info: a.type === 'stage' || a.type === 'quote', ok: a.type === 'assign' || a.done, warn: a.type === 'created' }"></span>
                  <span style="min-width: 0">
                    <strong>{{ typeLabel(a.type) }}</strong><template v-if="a.done"> · done</template> · {{ a.text }}
                    <span class="bo-hint" style="display: block">{{ a.by }}<template v-if="a.date"> · on {{ fmtDate(a.date) }}{{ a.time ? ' · ' + a.time : '' }}</template><template v-if="a.due && a.date && a.due < a.date"> · was due {{ fmtDate(a.due) }}</template></span>
                    <span v-if="a.followUp" class="bo-tag sm" :class="{ warn: a.followUp <= TODAY, info: a.followUp > TODAY }" style="margin-top: 4px">Follow-up {{ fmtDate(a.followUp) }}{{ a.followTime ? ' · ' + a.followTime : '' }}</span>
                    <div v-if="a.body" class="bo-mail">{{ a.body }}</div>
                    <span v-if="a.files && a.files.length" class="bo-lead-tags" style="margin-top: 6px">
                      <button v-for="fid in a.files.filter(fileById)" :key="fid" class="bo-attach" :title="`Download ${fileById(fid).name}`" @click="openFile(fileById(fid))"><span class="bo-fileic" :class="ext(fileById(fid).name)">{{ ext(fileById(fid).name).toUpperCase() }}</span><span>{{ fileById(fid).name }}</span></button>
                    </span>
                  </span>
                  <span class="bo-hint nowrap">{{ fmtDateTime(a.at) }}</span>
                </div>
              </div>
            </section>
          </template>

          <!-- Files -->
          <template v-else-if="tab === 'files'">
            <div class="bo-drop" :class="{ on: dragFiles }" @dragover.prevent="dragFiles = true" @dragleave="dragFiles = false" @drop.prevent="onDropFiles">
              Drag files here or <button class="bo-link" @click="fileInput.click()">browse</button>
              <div class="bo-hint" style="margin-top: 2px">PDF, Word, Excel, CSV or images · up to {{ FILE_RULES.maxMb }} MB each</div>
              <input ref="fileInput" type="file" multiple :accept="FILE_RULES.accept" hidden @change="onPick" />
            </div>
            <div v-for="e in fileErrs" :key="e" class="bo-err" role="alert">{{ e }}</div>
            <div class="bo-files">
              <div v-for="f in store.filesOf(active.id)" :key="f.id" class="bo-file">
                <span class="bo-fileic" :class="ext(f.name)">{{ ext(f.name).toUpperCase() }}</span>
                <span class="bo-file-name"><strong :title="f.name">{{ f.name }}</strong><span class="bo-hint">{{ kindLabel[f.kind] }} · {{ fileSize(f.size) }} · {{ f.by }} · {{ ago(f.at) }}</span></span>
                <button class="bo-btn sm" @click="openFile(f)">Download</button>
                <button v-if="f.kind !== 'quote'" class="bo-iconbtn sm" :aria-label="`Remove ${f.name}`" title="Remove" @click="store.removeFile(f.id); say('File removed', f.name)">×</button>
              </div>
            </div>
            <div v-if="!store.filesOf(active.id).length" class="bo-hint" style="text-align: center">No files yet. Quotation PDFs and email attachments appear here too.</div>
          </template>

          <!-- Audit -->
          <template v-else>
            <section class="bo-card">
              <div class="bo-pad" style="padding-bottom: 6px"><h3 class="bo-h3 bo-thtip">Audit trail <InfoTip text="Every change to this opportunity with who made it, when, and the value before and after. Entries cannot be edited or deleted." label="About the audit trail" /></h3></div>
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
    <BoDialog v-if="assignDlg" title="Assign owner" :description="`Assign an owner to ${store.lead(assignDlg.id).brokerage}${assignDlg.then ? ' before its stage can change' : ''}.`" @close="assignDlg = null">
      <label class="bo-lbl" for="dlg-op">Owner <span class="req">*</span></label>
      <select id="dlg-op" v-model="assignTo" class="bo-in" :class="{ err: assignErr }" :aria-invalid="assignErr ? 'true' : undefined" @change="assignErr = ''">
        <option value="" disabled>Select an owner</option>
        <option v-for="o in OPERATORS" :key="o.id" :value="o.id">{{ o.name }}</option>
      </select>
      <div v-if="assignErr" class="bo-err" role="alert">{{ assignErr }}</div>
      <template #footer><button class="bo-btn" @click="assignDlg = null">Cancel</button><button class="bo-btn pri" @click="confirmAssign">Save</button></template>
    </BoDialog>

    <!-- Move stage / Lost -->
    <BoDialog v-if="moveDlg" :title="moveTo === 'lost' ? 'Mark as lost' : 'Move stage'" :description="`${store.lead(moveDlg.id).brokerage} is in ${stageById(store.lead(moveDlg.id).stage).label}.${moveTo === 'lost' ? ' Open quotations will be declined.' : ''}`" :destructive="moveTo === 'lost'" @close="moveDlg = null">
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

    <!-- Won: which quotation was accepted -->
    <BoDialog v-if="wonDlg" title="Mark as won" :description="`${store.lead(wonDlg.id).brokerage} accepted the latest quotation. The deal closes on it.`" @close="wonDlg = null">
      <div>
        <span class="bo-lbl">Accepted quotation</span>
        <div v-if="wonPick" class="bo-file">
          <span class="bo-fileic" :class="wonPick.source === 'upload' ? (wonPick.doc.name.split('.').pop() || '').toLowerCase() : 'pdf'">{{ wonPick.source === 'upload' ? (wonPick.doc.name.split('.').pop() || '').toUpperCase() : 'PDF' }}</span>
          <span class="bo-file-name"><strong>{{ wonPick.id }} · {{ priceLabel(quoteTotals(wonPick), usd) }}</strong><span class="bo-hint">{{ wonPick.source === 'upload' ? wonPick.doc.name + ' · uploaded' : 'Built in Lista' }} · {{ wonPick.updatedAt ? 'updated ' + fmtDate(wonPick.updatedAt) : 'added ' + fmtDate(wonPick.createdAt) }} · {{ wonPick.status === 'sent' ? 'sent ' + fmtDate(wonPick.sentAt) : 'not marked as sent' }}<template v-if="wonPick.validUntil < TODAY"> · <span style="color: var(--bo-warn)">expired {{ fmtDate(wonPick.validUntil) }}</span></template></span></span>
          <button class="bo-btn sm" type="button" @click="downloadQuotePdf(wonPick, store.lead(wonDlg.id))">Download</button>
        </div>
        <div class="bo-hint">The latest quotation added, uploaded or updated.{{ wonDlg.older.length ? ` ${wonDlg.older.map(x => x.id).join(', ')} ${wonDlg.older.length === 1 ? 'is' : 'are'} older and will be declined.` : '' }} To close on different terms, upload or update the quotation first.</div>
      </div>
      <div v-if="wonPick && wonPick.status === 'draft'" class="bo-hint" style="color: var(--bo-text)">It was not marked as sent yet: it is recorded as sent and accepted today.</div>
      <div v-if="wonErr" class="bo-err" role="alert">{{ wonErr }}</div>
      <div v-if="wonPick && wonPick.source !== 'upload'" class="bo-hint">Its lines become the opportunity's products: {{ wonPick.seats }} seats · {{ billingLabel(wonPick.lines) }}.</div>
      <div v-if="wonExpired" class="bo-warnmsg">This quotation expired on {{ fmtDate(wonPick.validUntil) }}. Mark it as won only if the broker accepted these prices anyway.</div>
      <label class="bo-lbl" for="won-note" style="margin-top: 4px">Note</label>
      <textarea id="won-note" v-model="wonNote" class="bo-in" placeholder="Optional. For example: signed by the broker of record."></textarea>
      <template #footer><button class="bo-btn" @click="wonDlg = null">Cancel</button><button class="bo-btn pri" @click="confirmWon">Mark as won</button></template>
    </BoDialog>

    <!-- Mark activity done -->
    <BoDialog v-if="doneDlg" title="Mark as done" :description="`${doneDlg.summary} · was due ${fmtDate(doneDlg.due)}${doneDlg.time ? ' ' + doneDlg.time : ''}`" @close="doneDlg = null">
      <div class="bo-form2">
        <div>
          <label class="bo-lbl" for="done-date">Activity date <span class="req">*</span></label>
          <input id="done-date" v-model="doneDate" class="bo-in" :class="{ err: doneErrs.date }" type="date" :max="TODAY" :aria-invalid="doneErrs.date ? 'true' : undefined" @input="clearDone('date'); clearDone('time')" />
          <div v-if="doneErrs.date" class="bo-err" role="alert">{{ doneErrs.date }}</div>
        </div>
        <div>
          <label class="bo-lbl" for="done-time">Activity time <span class="req">*</span></label>
          <input id="done-time" v-model="doneTime" class="bo-in" :class="{ err: doneErrs.time }" type="time" :aria-invalid="doneErrs.time ? 'true' : undefined" @input="clearDone('time')" />
          <div v-if="doneErrs.time" class="bo-err" role="alert">{{ doneErrs.time }}</div>
        </div>
        <div>
          <label class="bo-lbl" for="done-follow">Follow-up date</label>
          <input id="done-follow" v-model="doneFollow" class="bo-in" :class="{ err: doneErrs.followUp }" type="date" :min="TODAY" :aria-invalid="doneErrs.followUp ? 'true' : undefined" @input="clearDone('followUp')" />
          <div v-if="doneErrs.followUp" class="bo-err" role="alert">{{ doneErrs.followUp }}</div>
        </div>
        <div>
          <label class="bo-lbl" for="done-ftime">Follow-up time</label>
          <input id="done-ftime" v-model="doneFollowTime" class="bo-in" type="time" @input="clearDone('followUp')" />
        </div>
      </div>
      <div class="bo-rowflex" style="gap: 6px">
        <span class="bo-hint">Follow up</span>
        <button v-for="[l, d] in quickDays" :key="l" type="button" class="bo-btn sm" :class="{ pri: doneFollow === addDays(TODAY, d) }" @click="doneFollow = doneFollow === addDays(TODAY, d) ? '' : addDays(TODAY, d); clearDone('followUp')">{{ l }}</button>
      </div>
      <div>
        <label class="bo-lbl" for="done-fb">Notes</label>
        <textarea id="done-fb" v-model="doneText" class="bo-in" rows="3" placeholder="Add details about this activity …"></textarea>
      </div>
      <div v-if="doneFollow">
        <label class="bo-lbl" for="done-fsum">Follow-up summary <span class="req">*</span></label>
        <input id="done-fsum" v-model="doneFollowSum" class="bo-in" :class="{ err: doneErrs.followUpSummary }" type="text" maxlength="120" :aria-invalid="doneErrs.followUpSummary ? 'true' : undefined" @input="clearDone('followUpSummary')" />
        <div v-if="doneErrs.followUpSummary" class="bo-err" role="alert">{{ doneErrs.followUpSummary }}</div>
      </div>
      <template #footer><button class="bo-btn" @click="doneDlg = null">Cancel</button><button class="bo-btn pri" @click="confirmDone">Done</button></template>
    </BoDialog>

    <CreateLeadDialog v-if="createDlg" @close="createDlg = false" @created="onCreated" @open="id => { createDlg = false; openLead(id) }" />
    <BoDialog v-if="productsDlg" title="Edit products" :description="`${store.lead(productsDlg).brokerage} · one plan and any add-ons. New quotations start from these products.`" wide @close="productsDlg = null">
      <ProductLines v-model="productsDraft" :errors="productsErr" />
      <template #footer><button class="bo-btn" @click="productsDlg = null">Cancel</button><button class="bo-btn pri" @click="saveProducts">Save products</button></template>
    </BoDialog>
    <QuoteDialog v-if="quoteDlg" :lead-id="quoteDlg.leadId" :quote-id="quoteDlg.quoteId" @close="quoteDlg = null" @saved="onQuoteSaved" />
    <!-- Expected close date -->
    <BoDialog v-if="closeDlg" title="Expected close" :description="`When do you expect ${store.lead(closeDlg.id).brokerage} to decide? It shows on the card and in the list.`" @close="closeDlg = null">
      <div>
        <label class="bo-lbl" for="close-date">Expected close <span class="req">*</span></label>
        <input id="close-date" v-model="closeDate" class="bo-in" :class="{ err: closeErr }" type="date" :min="TODAY" :aria-invalid="closeErr ? 'true' : undefined" @input="closeErr = ''" />
        <div v-if="closeErr" class="bo-err" role="alert">{{ closeErr }}</div>
      </div>
      <div class="bo-rowflex" style="gap: 6px">
        <button v-for="[lb, d] in [['In 2 weeks', 14], ['In 30 days', 30], ['In 60 days', 60], ['In 90 days', 90]]" :key="lb" type="button" class="bo-btn sm" :class="{ pri: closeDate === addDays(TODAY, d) }" @click="closeDate = addDays(TODAY, d); closeErr = ''">{{ lb }}</button>
      </div>
      <template #footer><button class="bo-btn" @click="closeDlg = null">Cancel</button><button class="bo-btn pri" @click="confirmClose">Save</button></template>
    </BoDialog>

    <!-- Mark a quotation as sent (it was sent outside Lista) -->
    <BoDialog v-if="sentDlg" :title="`Mark ${sentDlg.id} as sent`" description="Lista does not email quotations. Send the file to the broker yourself, then record it here." @close="sentDlg = null">
      <div class="bo-file">
        <span class="bo-fileic" :class="sentDlg.source === 'upload' ? (sentDlg.doc.name.split('.').pop() || '').toLowerCase() : 'pdf'">{{ sentDlg.source === 'upload' ? (sentDlg.doc.name.split('.').pop() || '').toUpperCase() : 'PDF' }}</span>
        <span class="bo-file-name"><strong>{{ sentDlg.source === 'upload' ? sentDlg.doc.name : sentDlg.id + '.pdf' }}</strong><span class="bo-hint">{{ priceLabel(quoteTotals(sentDlg), usd) }} · valid until {{ fmtDate(sentDlg.validUntil) }}</span></span>
        <button class="bo-btn sm" type="button" @click="downloadQuotePdf(sentDlg, store.lead(sentDlg.leadId))">Download</button>
      </div>
      <div>
        <label class="bo-lbl" for="sent-date">Sent on <span class="req">*</span></label>
        <input id="sent-date" v-model="sentDate" class="bo-in" :class="{ err: sentErrs.date }" type="date" :max="TODAY" :aria-invalid="sentErrs.date ? 'true' : undefined" @input="sentErrs = {}" />
        <div v-if="sentErrs.date" class="bo-err" role="alert">{{ sentErrs.date }}</div>
      </div>
      <div>
        <label class="bo-lbl" for="sent-note">Note</label>
        <input id="sent-note" v-model="sentNote" class="bo-in" type="text" maxlength="120" placeholder="Optional. For example: sent by WhatsApp to the broker of record." />
      </div>
      <div v-if="sentDlg.then || ['new', 'contacted'].includes(store.lead(sentDlg.leadId).stage)" class="bo-hint">The opportunity moves to Quotation sent.</div>
      <template #footer><button class="bo-btn" @click="sentDlg = null">Cancel</button><button class="bo-btn pri" @click="confirmSent">Mark as sent</button></template>
    </BoDialog>
    <ScheduleDialog v-if="scheduleDlg" :lead-id="typeof scheduleDlg === 'string' ? scheduleDlg : null" :customer="scheduleDlg.customer || ''" @close="scheduleDlg = null" @done="id => { say('Activity scheduled', `${store.lead(id).brokerage} · ${id}`); scheduleDlg = null }" />

    <div v-if="actMenu" class="bo-menu bo-actmenu" role="menu" :aria-label="`Actions for ${store.lead(actMenu.id).brokerage}`" :style="{ position: 'fixed', left: actMenu.x + 'px', top: actMenu.y + 'px', right: 'auto' }">
      <template v-for="it in actItems(actMenu.id)" :key="it.k">
        <button role="menuitem" @click.stop="runAct(it.k)">{{ it.label }}</button>
      </template>
    </div>

    <div v-if="stageMenu" class="bo-menu bo-stagemenu" role="menu" :style="{ position: 'fixed', left: stageMenu.x + 'px', top: stageMenu.y + 'px', right: 'auto' }">
      <div class="bo-menu-head">Move {{ store.lead(stageMenu.id).brokerage }} to</div>
      <button v-for="s in STAGES" :key="s.id" role="menuitem" :disabled="store.lead(stageMenu.id).stage === s.id" @click="pickStage(s.id)">
        <span class="bo-pill" :class="s.tone">{{ s.label }}</span>
        <span class="bo-hint" style="margin-left: auto">{{ store.lead(stageMenu.id).stage === s.id ? 'Current' : stageRule[s.id] }}</span>
      </button>
    </div>

    <div class="bo-toastwrap" aria-live="polite">
      <div v-if="toast" class="bo-toast" :class="toast.tone"><strong>{{ toast.title }}</strong><span>{{ toast.msg }}</span><button v-if="toast.action" class="bo-link" style="margin-left: 4px" @click="toast.action.run()">{{ toast.action.label }}</button><button class="bo-iconbtn sm" aria-label="Dismiss" @click="toast = null">×</button></div>
    </div>
  </div>
</template>
