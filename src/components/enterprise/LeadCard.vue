<script setup>
// THE CRM lead card (Figma: "Lead card" component set). Edit the card here only.
// States mirror the Figma variants: Activity = overdue | today | planned | none, Operator = assigned | unassigned,
// State = default | hover (CSS) | dragging (while dragged).
import { computed, ref } from 'vue'
import { useEnterpriseStore } from '../../store/enterprise'
import PriorityTag from './PriorityTag.vue'
import { stageById, operatorById, countryByCode, ACTIVITY_TYPES, TODO_TYPES, ICONS, OPEN_STAGES, dueState, dueLabel, daysSince, closeState, closeLabel, valueShort } from '../../data/enterprise'

const props = defineProps({ lead: { type: Object, required: true } })
const emit = defineEmits(['open', 'schedule', 'assign', 'dragstart', 'dragend'])
const store = useEnterpriseStore()
const CLIP = 'M16 7l-7.5 7.5a2 2 0 0 0 2.8 2.8L19 9.6a4 4 0 0 0-5.7-5.7L5.6 11.6a6 6 0 0 0 8.5 8.5L20 14'
const CLOCK = 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'
const types = [...ACTIVITY_TYPES, ...TODO_TYPES]
const icon = t => (types.find(a => a.id === t) || {}).icon || (t === 'quote' ? ICONS.quote : CLOCK)
const label = t => (types.find(a => a.id === t) || {}).label || t

const l = computed(() => props.lead)
const next = computed(() => store.nextTodo(l.value.id))
const last = computed(() => store.lastActivity(l.value.id))
const state = computed(() => store.activityState(l.value.id)) // overdue | today | planned | none
const files = computed(() => store.filesOf(l.value.id).length)
const days = computed(() => daysSince(l.value.stageSince))
const stale = computed(() => OPEN_STAGES.includes(l.value.stage) && days.value > 14)
const value = computed(() => valueShort(store.valueOf(l.value.id)))
const dragging = ref(false)
const onDragStart = e => { dragging.value = true; emit('dragstart', e) }
const onDragEnd = e => { dragging.value = false; emit('dragend', e) }
</script>

<template>
  <article
    class="bo-lead" :class="['act-' + state, { unassigned: !l.operator, dragging }]" draggable="true" tabindex="0"
    :aria-label="`${l.brokerage}, ${stageById(l.stage).label}. Press Enter to open.`"
    @dragstart="onDragStart" @dragend="onDragEnd" @click="emit('open', 'details')" @keydown.enter.self="emit('open', 'details')"
  >
    <div class="bo-between" style="gap: 6px; flex-wrap: nowrap">
      <strong class="bo-lead-title">{{ l.brokerage }}</strong>
      <span class="bo-cc" :title="countryByCode(l.country).name">{{ l.country }}</span>
    </div>
    <div class="bo-lead-mrr">{{ value }}<span class="bo-hint" style="font-weight: 400"> · {{ l.products.length }} product{{ l.products.length === 1 ? '' : 's' }}</span></div>
    <div class="bo-sub2" style="margin: 0">{{ l.first }} {{ l.last }} · {{ l.offices }} offices</div>
    <div v-if="l.expectedClose" class="bo-close" :class="closeState(l)" :title="closeState(l) === 'overdue' ? 'Expected close date has passed' : l.stage === 'won' ? 'Closed on' : 'Expected close'">
      <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" /></svg>{{ closeLabel(l) }}<template v-if="closeState(l) === 'overdue'"> · overdue</template>
    </div>
    <!-- Activity inside the card: next scheduled step, else the last thing that happened -->
    <div v-if="next" class="bo-lead-act" :class="dueState(next.due, next.time)" @click.stop="emit('open', 'activity')">
      <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path :d="icon(next.type)" /></svg>
      <span class="bo-lead-act-text"><strong>{{ dueLabel(next.due, next.time) }}</strong> · {{ next.summary }}</span>
    </div>
    <div v-else-if="last" class="bo-lead-act" @click.stop="emit('open', 'activity')">
      <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path :d="icon(last.type)" /></svg>
      <span class="bo-lead-act-text">{{ last.text }}</span>
    </div>
    <div class="bo-lead-foot">
      <PriorityTag :value="l.priority" small @set="v => store.setPriority(l.id, v)" />
      <button class="bo-due" :class="state" :title="next ? `${label(next.type)} · ${dueLabel(next.due, next.time)}` : 'No activity scheduled. Click to schedule one.'" :aria-label="next ? `Next activity ${dueLabel(next.due, next.time)}` : 'Schedule an activity'" @click.stop="next ? emit('open', 'activity') : emit('schedule')">
        <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path :d="next ? icon(next.type) : CLOCK" /></svg>
      </button>
      <span v-if="files" class="bo-hint" :title="`${files} attachments`"><svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true" style="width: 13px; height: 13px"><path :d="CLIP" /></svg>{{ files }}</span>
      <span style="flex: 1"></span>
      <span class="bo-days" :class="{ stale }" :title="`${days} days in ${stageById(l.stage).label}`">{{ days }}d</span>
      <span v-if="l.operator" class="bo-av sm" :title="operatorById(l.operator).name">{{ operatorById(l.operator).initials }}</span>
      <button v-else class="bo-av sm empty bo-avbtn" title="No owner yet. Click to assign one." aria-label="Assign an owner" @click.stop="emit('assign')">?</button>
    </div>
  </article>
</template>
