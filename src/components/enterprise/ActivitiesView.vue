<script setup>
// Enterprise activities: one list of everything planned (calls, emails, meetings, to-dos) and everything done,
// across all customers. Status tabs on top, then filters by date, type and customer (assignee under More filters).
import { computed, ref, watch } from 'vue'
import { useEnterpriseStore } from '../../store/enterprise'
import { OPERATORS, operatorById, stageById, OPEN_STAGES, ACTIVITY_TYPES, TODO_TYPES, ICONS, dueState, dueLabel, ago, addDays, TODAY } from '../../data/enterprise'
import { fmtDate } from '../../utils/format'
import InfoTip from '../InfoTip.vue'

const emit = defineEmits(['open', 'done', 'schedule'])
const store = useEnterpriseStore()

const TYPES = [...TODO_TYPES, ...ACTIVITY_TYPES.filter(a => !TODO_TYPES.some(t => t.id === a.id))] // Call, Email, Meeting, To-do, Note
const LOGGED = ACTIVITY_TYPES.map(a => a.id)
const STATUS = [['all', 'All'], ['overdue', 'Overdue'], ['today', 'Due today'], ['upcoming', 'Upcoming'], ['done', 'Done']]
const STATUS_PILL = { overdue: ['bad', 'Overdue'], today: ['warn', 'Due today'], upcoming: ['info', 'Upcoming'], done: ['ok', 'Done'] }
const DATES = [['any', 'Any date'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'This week'], ['next7', 'Next 7 days'], ['last7', 'Last 7 days'], ['month', 'This month'], ['custom', 'Custom range…']]
const HELP = [
  'Planned activities stay here until someone marks them done; done ones come from the history of each opportunity.',
  'Overdue: the due date or time has passed. Due today: later today. Upcoming: from tomorrow.',
  'Date filters use the due date for planned activities and the done date for done ones.'
].join(String.fromCharCode(10))

const typeOf = id => TYPES.find(t => t.id === id) || { label: id, icon: null }
const opByName = n => OPERATORS.find(o => o.name === n)

/* ---------- One row per planned or done activity ---------- */
const rows = computed(() => [
  ...store.todos.map(t => {
    const s = dueState(t.due, t.time)
    return { key: t.id, todo: t, leadId: t.leadId, type: t.type, subject: t.summary, day: t.due, time: t.time || '', status: s === 'planned' ? 'upcoming' : s, assignee: t.assignee || '' }
  }),
  ...store.activities.filter(a => LOGGED.includes(a.type)).map(a => ({
    key: a.id, leadId: a.leadId, type: a.type, subject: a.text, day: a.at.slice(0, 10), time: a.at.slice(11, 16), at: a.at,
    status: 'done', assignee: (opByName(a.by) || {}).id || '', byName: a.by, files: (a.files || []).length
  }))
])

/* ---------- Filters ---------- */
const status = ref('all'), q = ref(''), date = ref('any'), from = ref(''), to = ref(''), type = ref('all'), customer = ref('all'), opp = ref('all'), assignee = ref('all')
const showMore = ref(false)
const moreCount = computed(() => (assignee.value !== 'all' ? 1 : 0) + (opp.value !== 'all' ? 1 : 0))
const hasFilters = computed(() => q.value || date.value !== 'any' || type.value !== 'all' || customer.value !== 'all' || opp.value !== 'all' || assignee.value !== 'all' || status.value !== 'all')
const clearFilters = () => { status.value = 'all'; q.value = ''; date.value = 'any'; from.value = to.value = ''; type.value = customer.value = opp.value = assignee.value = 'all' }
const rangeErr = computed(() => (date.value === 'custom' && from.value && to.value && from.value > to.value ? 'The start date is after the end date.' : ''))
const range = computed(() => {
  const d = date.value
  if (d === 'today') return [TODAY, TODAY]
  if (d === 'tomorrow') return [addDays(TODAY, 1), addDays(TODAY, 1)]
  if (d === 'week') { const mon = addDays(TODAY, -((new Date(TODAY + 'T00:00:00Z').getUTCDay() + 6) % 7)); return [mon, addDays(mon, 6)] }
  if (d === 'next7') return [TODAY, addDays(TODAY, 6)]
  if (d === 'last7') return [addDays(TODAY, -6), TODAY]
  if (d === 'month') { const [y, m] = TODAY.split('-').map(Number); return [TODAY.slice(0, 8) + '01', new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)] }
  if (d === 'custom' && !rangeErr.value) return [from.value || '0000-01-01', to.value || '9999-12-31']
  return null
})
// Customer = brokerage (it can have several opportunities); Opportunity narrows to one lead of that customer.
const customers = computed(() => [...new Set(rows.value.map(r => store.lead(r.leadId)?.brokerage).filter(Boolean))].sort((a, b) => a.localeCompare(b)))
const custOpps = computed(() => (customer.value === 'all' ? [] : store.opportunitiesOf(customer.value)))
watch(customer, () => { opp.value = 'all' })
// Schedule from here: prefill the customer, and the opportunity when one is chosen and still open
const scheduleCtx = () => ({ customer: customer.value === 'all' ? '' : customer.value, leadId: opp.value !== 'all' && OPEN_STAGES.includes(store.lead(opp.value).stage) ? opp.value : null })
const leadName = l => `${l.first} ${l.last}`

// Every filter except the status tab (so each tab can show its own count)
const base = computed(() => {
  const s = q.value.trim().toLowerCase(), r = range.value
  return rows.value.filter(x => {
    if (type.value !== 'all' && x.type !== type.value) return false
    if (customer.value !== 'all' && store.lead(x.leadId).brokerage !== customer.value) return false
    if (opp.value !== 'all' && x.leadId !== opp.value) return false
    if (assignee.value === 'unassigned' ? x.assignee : assignee.value !== 'all' && x.assignee !== assignee.value) return false
    if (r && (x.day < r[0] || x.day > r[1])) return false
    if (s) { const l = store.lead(x.leadId); if (![x.subject, l.brokerage, leadName(l), l.id].some(v => v.toLowerCase().includes(s))) return false }
    return true
  })
})
const counts = computed(() => Object.fromEntries(STATUS.map(([k]) => [k, k === 'all' ? base.value.length : base.value.filter(x => x.status === k).length])))
const ORDER = { overdue: 0, today: 1, upcoming: 2, done: 3 }
const shown = computed(() => base.value
  .filter(x => status.value === 'all' || x.status === status.value)
  .sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.status === 'done'
    ? (a.at < b.at ? 1 : -1)
    : (a.day + (a.time || '99')).localeCompare(b.day + (b.time || '99')))))

const PAGE = 25
const limit = ref(PAGE)
watch([status, q, date, from, to, type, customer, opp, assignee], () => (limit.value = PAGE))
const page = computed(() => shown.value.slice(0, limit.value))

const emptyText = computed(() => {
  if (!rows.value.length) return ['No activities yet.', 'Schedule a call, email or meeting with a customer to see it here.']
  if (status.value !== 'all' && counts.value.all && !hasFiltersBesidesStatus.value) {
    return { overdue: ['Nothing overdue.', 'Every planned activity is on time.'], today: ['Nothing due today.', 'Check Upcoming for what comes next.'], upcoming: ['Nothing planned after today.', 'Schedule the next step for your open opportunities.'], done: ['Nothing done yet.', 'Activities show here once they are marked done or logged.'] }[status.value]
  }
  return ['No activities match these filters.', 'Try another date, type or customer.']
})
const hasFiltersBesidesStatus = computed(() => q.value || date.value !== 'any' || type.value !== 'all' || customer.value !== 'all' || opp.value !== 'all' || assignee.value !== 'all')
const canSchedule = computed(() => store.leads.some(l => OPEN_STAGES.includes(l.stage)))
</script>

<template>
  <section class="bo-card bo-pad bo-stack" style="gap: 12px">
    <div class="bo-between" style="align-items: center">
      <slot name="switch" />
      <div class="bo-rowflex" style="gap: 10px">
        <span class="bo-hint">{{ shown.length }} {{ shown.length === 1 ? 'activity' : 'activities' }}</span>
        <span class="bo-thtip bo-hint">How it works <InfoTip :text="HELP" label="How activities work" align="right" /></span>
        <button class="bo-btn pri" :disabled="!canSchedule" @click="emit('schedule', scheduleCtx())">+ Schedule activity</button>
      </div>
    </div>

    <div class="bo-tabs" role="tablist" aria-label="Activity status">
      <button v-for="[k, label] in STATUS" :key="k" class="bo-tab" role="tab" :class="{ on: status === k }" :aria-selected="status === k" @click="status = k">
        {{ label }}<span class="n" :class="{ bad: k === 'overdue' && counts.overdue }">{{ counts[k] }}</span>
      </button>
    </div>

    <div class="bo-filters">
      <div class="bo-fsearch">
        <label class="bo-flabel" for="act-q">Search</label>
        <input id="act-q" v-model="q" class="bo-in" type="search" placeholder="Subject, customer, contact or opportunity ID" />
      </div>
      <div>
        <label class="bo-flabel" for="act-date">Date</label>
        <select id="act-date" v-model="date" class="bo-in">
          <option v-for="[k, l] in DATES" :key="k" :value="k">{{ l }}</option>
        </select>
      </div>
      <div>
        <label class="bo-flabel" for="act-type">Type</label>
        <select id="act-type" v-model="type" class="bo-in">
          <option value="all">All types</option>
          <option v-for="t in TYPES" :key="t.id" :value="t.id">{{ t.label }}</option>
        </select>
      </div>
      <div>
        <label class="bo-flabel" for="act-cust">Customer</label>
        <select id="act-cust" v-model="customer" class="bo-in">
          <option value="all">All customers</option>
          <option v-for="c in customers" :key="c" :value="c">{{ c }}</option>
        </select>
      </div>
      <template v-if="date === 'custom'">
        <div>
          <label class="bo-flabel" for="act-from">From</label>
          <input id="act-from" v-model="from" class="bo-in" :class="{ err: rangeErr }" type="date" :aria-invalid="rangeErr ? 'true' : undefined" />
        </div>
        <div>
          <label class="bo-flabel" for="act-to">To</label>
          <input id="act-to" v-model="to" class="bo-in" :class="{ err: rangeErr }" type="date" :aria-invalid="rangeErr ? 'true' : undefined" />
        </div>
      </template>
      <div v-if="showMore">
        <label class="bo-flabel" for="act-opp">Opportunity</label>
        <select id="act-opp" v-model="opp" class="bo-in" :disabled="customer === 'all'" :title="customer === 'all' ? 'Choose a customer first' : undefined">
          <option value="all">{{ customer === 'all' ? 'Choose a customer first' : 'All opportunities' }}</option>
          <option v-for="o in custOpps" :key="o.id" :value="o.id">{{ o.id }} · {{ stageById(o.stage).label }}</option>
        </select>
      </div>
      <div v-if="showMore">
        <label class="bo-flabel" for="act-who">Assigned to</label>
        <select id="act-who" v-model="assignee" class="bo-in">
          <option value="all">Everyone</option><option value="unassigned">Unassigned</option>
          <option v-for="o in OPERATORS" :key="o.id" :value="o.id">{{ o.name }}</option>
        </select>
      </div>
      <div class="bo-factions">
        <button class="bo-btn" :aria-expanded="showMore" @click="showMore = !showMore">{{ showMore ? 'Fewer filters' : 'More filters' }}<span v-if="!showMore && moreCount" class="bo-count">{{ moreCount }}</span></button>
        <button class="bo-btn" :disabled="!hasFilters" @click="clearFilters">Clear filters</button>
      </div>
    </div>
    <div v-if="rangeErr" class="bo-err" role="alert" style="margin-top: -4px">{{ rangeErr }}</div>
  </section>

  <section class="bo-card" aria-label="Activities">
    <div v-if="!shown.length" class="bo-empty">
      <div style="font-weight: 600; color: var(--bo-text)">{{ emptyText[0] }}</div>
      <div style="margin: 4px 0 12px">{{ emptyText[1] }}</div>
      <button v-if="hasFilters" class="bo-btn" @click="clearFilters">Clear filters</button>
      <button v-else-if="canSchedule" class="bo-btn" @click="emit('schedule', scheduleCtx())">Schedule activity</button>
    </div>
    <div v-else class="bo-tablewrap">
      <table class="bo-table roomy dense bo-acttable">
        <thead>
          <tr>
            <th style="width: 44px"><span class="bo-sr">Done</span></th>
            <th>Activity</th>
            <th>Customer</th>
            <th>Status</th>
            <th>Due / done</th>
            <th>Assigned to</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in page" :key="r.key" class="click" :class="{ done: r.status === 'done' }" @click="emit('open', r.leadId)">
            <td @click.stop>
              <button v-if="r.todo" class="bo-tick" :aria-label="`Mark as done: ${r.subject}`" title="Mark as done" @click="emit('done', r.todo)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" /></svg>
              </button>
              <span v-else class="bo-tick on" role="img" aria-label="Done"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9" /></svg></span>
            </td>
            <td style="min-width: 260px; max-width: 420px">
              <div class="bo-rowflex" style="gap: 10px; flex-wrap: nowrap; align-items: flex-start">
                <span class="bo-due" :class="r.status === 'upcoming' ? 'planned' : r.status === 'done' ? '' : r.status" style="cursor: default; margin-top: 1px"><svg v-if="typeOf(r.type).icon" class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path :d="typeOf(r.type).icon" /></svg></span>
                <span style="min-width: 0">
                  <span class="bo-clamp" style="font-weight: 600">{{ r.subject }}</span>
                  <span class="bo-sub2" style="display: block">{{ typeOf(r.type).label }}<template v-if="r.files"> · {{ r.files }} attachment{{ r.files > 1 ? 's' : '' }}</template></span>
                </span>
              </div>
            </td>
            <td style="min-width: 180px">
              <div style="font-weight: 600">{{ store.lead(r.leadId).brokerage }}</div>
              <div class="bo-sub2"><span class="bo-mono">{{ r.leadId }}</span> · {{ stageById(store.lead(r.leadId).stage).label }}</div>
            </td>
            <td class="nowrap"><span class="bo-pill" :class="STATUS_PILL[r.status][0]">{{ STATUS_PILL[r.status][1] }}</span></td>
            <td class="nowrap">
              <div :class="['bo-duetext', r.status === 'upcoming' ? 'planned' : r.status]" style="font-size: 13px">{{ r.status === 'done' ? ago(r.at) : dueLabel(r.day, r.time) }}</div>
              <div class="bo-sub2">{{ fmtDate(r.day) }}<template v-if="r.time"> · {{ r.time }}</template></div>
            </td>
            <td class="nowrap">
              <span v-if="r.assignee" class="bo-rowflex" style="gap: 6px; flex-wrap: nowrap"><span class="bo-av sm">{{ operatorById(r.assignee).initials }}</span>{{ operatorById(r.assignee).name }}</span>
              <span v-else-if="r.byName" class="bo-hint">{{ r.byName }}</span>
              <span v-else class="bo-hint">Unassigned</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="shown.length > limit" class="bo-more">
        <span class="bo-hint">Showing {{ limit }} of {{ shown.length }}</span>
        <button class="bo-btn sm" @click="limit += PAGE">Show {{ Math.min(PAGE, shown.length - limit) }} more</button>
      </div>
    </div>
  </section>
</template>
