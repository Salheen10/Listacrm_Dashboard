<script setup>
// One Date range field for every list in the Backoffice.
// The field shows the current range; it opens a panel with quick presets on the left and a two-month calendar
// on the right. Presets apply at once; a picked range applies with Apply. Same v-models everywhere: when / from / to
// (when = a preset id, the "all" value, or 'custom' with from–to as YYYY-MM-DD).
import { computed, ref, nextTick, onBeforeUnmount } from 'vue'
import { PAST_PRESETS } from '../utils/dateRange'
import { fmtDate } from '../utils/format'
import { TODAY as DATA_TODAY } from '../data/subscriptions'

defineOptions({ inheritAttrs: false })
const props = defineProps({
  id: { type: String, required: true },
  label: { type: String, default: 'Date range' },
  allLabel: { type: String, default: 'All time' },
  allValue: { type: String, default: 'all' },
  allowAll: { type: Boolean, default: true },
  presets: { type: Array, default: () => PAST_PRESETS },
  counts: { type: Function, default: null }, // optional: preset id -> number of rows
  min: { type: String, default: undefined },
  max: { type: String, default: undefined },
  today: { type: String, default: DATA_TODAY },
  width: { type: String, default: undefined }
})
const when = defineModel('when', { type: String, default: 'all' })
const from = defineModel('from', { type: String, default: '' })
const to = defineModel('to', { type: String, default: '' })

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return iso(t.getUTCFullYear(), t.getUTCMonth(), 1) }
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1
const noYear = d => fmtDate(d).replace(/, \d{4}$/, '')
const fmtRange = (a, b) => (!a ? '' : !b || a === b ? fmtDate(a) : a.slice(0, 4) === b.slice(0, 4) ? `${noYear(a)} – ${fmtDate(b)}` : `${fmtDate(a)} – ${fmtDate(b)}`)

const list = computed(() => [...(props.allowAll ? [[props.allValue, props.allLabel]] : []), ...props.presets.filter(p => p[0] !== 'custom')])
const isAll = computed(() => props.allowAll && when.value === props.allValue)
const text = computed(() => {
  if (when.value === 'custom') return from.value && to.value ? fmtRange(from.value, to.value) : from.value ? `From ${fmtDate(from.value)}` : to.value ? `Until ${fmtDate(to.value)}` : 'Custom range'
  return (list.value.find(p => p[0] === when.value) || [, props.allLabel])[1]
})
const countOf = v => (props.counts && v !== props.allValue ? props.counts(v) : null)

/* ---------- Panel ---------- */
const open = ref(false), alignRight = ref(false)
const root = ref(null), trigger = ref(null), panel = ref(null)
const dFrom = ref(''), dTo = ref(''), hover = ref(''), view = ref('')
function show() {
  dFrom.value = when.value === 'custom' ? from.value : ''
  dTo.value = when.value === 'custom' ? to.value : ''
  hover.value = ''
  // The later of the two months shows the end of the range (or today), so recent dates are in view
  const anchor = dTo.value || dFrom.value || (props.max && props.max < props.today ? props.max : props.min && props.min > props.today ? props.min : props.today)
  view.value = shiftMonth(anchor.slice(0, 8) + '01', dFrom.value && dTo.value && dFrom.value.slice(0, 7) === dTo.value.slice(0, 7) ? 0 : -1)
  if (!dFrom.value && props.min && props.min >= props.today) view.value = props.min.slice(0, 8) + '01'
  const r = trigger.value.getBoundingClientRect()
  alignRight.value = r.left + 660 > window.innerWidth
  open.value = true
  document.addEventListener('mousedown', outside)
  nextTick(() => panel.value?.querySelector('.bo-dr-preset.on, .bo-dr-preset')?.focus())
}
function close(focus = true) {
  open.value = false
  document.removeEventListener('mousedown', outside)
  if (focus) nextTick(() => trigger.value?.focus())
}
const outside = e => { if (!root.value?.contains(e.target)) close(false) }
onBeforeUnmount(() => document.removeEventListener('mousedown', outside))
const toggle = () => (open.value ? close() : show())
function pick(v) { when.value = v; from.value = to.value = ''; close() }
function clear() { when.value = props.allValue; from.value = to.value = '' }

/* ---------- Calendar ---------- */
const months = computed(() => [0, 1].map(n => {
  const first = shiftMonth(view.value, n), [y, m] = first.split('-').map(Number)
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), total = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells = Array.from({ length: lead }, () => null).concat(Array.from({ length: total }, (_, i) => iso(y, m - 1, i + 1)))
  return { key: first, title: `${MONTHS[m - 1]} ${y}`, cells }
}))
const out = d => (props.min && d < props.min) || (props.max && d > props.max)
const end = computed(() => dTo.value || (dFrom.value && hover.value > dFrom.value ? hover.value : ''))
const dayClass = d => ({
  start: d === dFrom.value, end: d === (dTo.value || end.value), mid: dFrom.value && end.value && d > dFrom.value && d < end.value,
  today: d === props.today, preview: !dTo.value && end.value && d > dFrom.value && d <= end.value
})
function choose(d) {
  if (out(d)) return
  if (!dFrom.value || dTo.value || d < dFrom.value) { dFrom.value = d; dTo.value = '' } else dTo.value = d
}
const summary = computed(() => !dFrom.value ? 'Pick a start date' : !dTo.value ? `${fmtDate(dFrom.value)} – pick an end date` : `${fmtRange(dFrom.value, dTo.value)} · ${days(dFrom.value, dTo.value)} ${days(dFrom.value, dTo.value) === 1 ? 'day' : 'days'}`)
function apply() {
  if (!dFrom.value) return
  when.value = 'custom'; from.value = dFrom.value; to.value = dTo.value || dFrom.value
  close()
}
// Arrow keys move between days; Enter/Space picks (the button's own click)
function onDayKey(e, d) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
  if (!step) return
  e.preventDefault()
  const t = new Date(Date.parse(d) + step * 864e5).toISOString().slice(0, 10)
  if (!months.value.some(mo => mo.cells.includes(t))) view.value = shiftMonth(view.value, step > 0 ? 1 : -1)
  nextTick(() => panel.value?.querySelector(`[data-d="${t}"]`)?.focus())
}
const canPrev = computed(() => !props.min || view.value.slice(0, 7) > props.min.slice(0, 7))
const canNext = computed(() => !props.max || shiftMonth(view.value, 1).slice(0, 7) < props.max.slice(0, 7))
</script>

<template>
  <div ref="root" class="bo-dr" :style="width ? { width } : null" @keydown.esc.stop="open && close()">
    <label class="bo-flabel" :for="id">{{ label }}</label>
    <div class="bo-dr-field">
      <button :id="id" ref="trigger" type="button" class="bo-in bo-dr-trigger" :class="{ muted: isAll }" aria-haspopup="dialog" :aria-expanded="open" @click="toggle">
        <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
        <span class="bo-dr-text">{{ text }}</span>
        <svg class="bo-ic bo-dr-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <button v-if="allowAll && !isAll" type="button" class="bo-dr-clear" :aria-label="`Clear ${label.toLowerCase()}`" @click="clear">
        <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>

    <div v-if="open" ref="panel" class="bo-dr-panel" :class="{ right: alignRight }" role="dialog" :aria-label="`Choose ${label.toLowerCase()}`">
      <div class="bo-dr-presets" role="group" aria-label="Quick ranges">
        <button v-for="p in list" :key="p[0]" type="button" class="bo-dr-preset" :class="{ on: when === p[0] }" :aria-pressed="when === p[0]" @click="pick(p[0])">
          <span>{{ p[1] }}</span><span v-if="countOf(p[0]) != null" class="bo-dr-n">{{ countOf(p[0]) }}</span>
        </button>
        <div class="bo-dr-preset static" :class="{ on: when === 'custom' }">Custom range</div>
      </div>
      <div class="bo-dr-cal">
        <div class="bo-dr-months">
          <div v-for="(mo, i) in months" :key="mo.key" class="bo-dr-month" :class="{ second: i === 1 }">
            <div class="bo-dr-mhead">
              <button v-if="i === 0" type="button" class="bo-dr-nav" aria-label="Previous month" :disabled="!canPrev" @click="view = shiftMonth(view, -1)"><svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg></button>
              <span v-else class="bo-dr-navsp"></span>
              <strong>{{ mo.title }}</strong>
              <button v-if="i === 1" type="button" class="bo-dr-nav" aria-label="Next month" :disabled="!canNext" @click="view = shiftMonth(view, 1)"><svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button>
              <button v-else type="button" class="bo-dr-nav bo-dr-nav-m" aria-label="Next month" :disabled="!canNext" @click="view = shiftMonth(view, 1)"><svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg></button>
            </div>
            <div class="bo-dr-grid" role="grid" :aria-label="mo.title">
              <span v-for="w in DOW" :key="w" class="bo-dr-dow" role="columnheader">{{ w }}</span>
              <template v-for="(d, k) in mo.cells" :key="k">
                <span v-if="!d" class="bo-dr-blank"></span>
                <button v-else type="button" class="bo-dr-day" :class="dayClass(d)" :data-d="d" :disabled="out(d)" :aria-label="fmtDate(d)" :aria-pressed="d === dFrom || d === dTo"
                  @click="choose(d)" @mouseenter="hover = d" @keydown="onDayKey($event, d)">{{ +d.slice(8) }}</button>
              </template>
            </div>
          </div>
        </div>
        <div class="bo-dr-foot">
          <span class="bo-dr-sum" aria-live="polite">{{ summary }}</span>
          <button type="button" class="bo-btn sm" @click="close()">Cancel</button>
          <button type="button" class="bo-btn sm pri" :disabled="!dFrom" @click="apply">Apply</button>
        </div>
      </div>
    </div>
  </div>
</template>
