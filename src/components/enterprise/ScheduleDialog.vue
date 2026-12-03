<script setup>
// Schedule the next activity on a lead (call, email, meeting or to-do) with a due date and an owner.
// Every activity belongs to a customer (brokerage) AND one of its opportunities: a customer can have several.
// Without a leadId (from the Activities list) the operator picks the customer, then the opportunity.
import { computed, reactive, ref, watch } from 'vue'
import BoDialog from '../BoDialog.vue'
import { useEnterpriseStore } from '../../store/enterprise'
import { TODO_TYPES, OPERATORS, OPEN_STAGES, TODAY, addDays, stageById, operatorById, valueShort } from '../../data/enterprise'

const props = defineProps({ leadId: { type: String, default: null }, customer: { type: String, default: '' } })
const emit = defineEmits(['close', 'done'])
const store = useEnterpriseStore()
const errors = ref({})
const clear = k => { if (errors.value[k]) errors.value = { ...errors.value, [k]: '' } }
const pickLead = !props.leadId
const leadId = ref(props.leadId || '')
const lead = computed(() => (leadId.value ? store.lead(leadId.value) : null))
// Customers with at least one open opportunity, with their open count
const customers = computed(() => {
  const m = new Map()
  for (const l of store.leads) {
    const c = m.get(l.brokerage) || { name: l.brokerage, open: 0, all: 0 }
    c.all++; if (OPEN_STAGES.includes(l.stage)) c.open++
    m.set(l.brokerage, c)
  }
  return [...m.values()].filter(c => c.open).sort((a, b) => a.name.localeCompare(b.name))
})
const customer = ref(props.leadId ? store.lead(props.leadId).brokerage : (customers.value.some(c => c.name === props.customer) ? props.customer : ''))
const opps = computed(() => (customer.value ? store.opportunitiesOf(customer.value) : []))
const isOpen = l => OPEN_STAGES.includes(l.stage)
watch(customer, () => {
  const open = opps.value.filter(isOpen)
  leadId.value = open.length === 1 ? open[0].id : ''
  clear('customer'); clear('lead')
}, { immediate: pickLead })
const f = reactive({ type: 'call', summary: '', due: addDays(TODAY, 2), time: '', assignee: (lead.value && lead.value.operator) || '' })
watch(leadId, () => { if (lead.value && lead.value.operator) f.assignee = lead.value.operator; clear('lead') })
const save = () => {
  const r = leadId.value ? store.schedule(leadId.value, f) : { ok: false, errors: {} }
  const errs = { ...(r.errors || {}) }
  if (!customer.value) errs.customer = 'Choose the customer.'
  else if (!leadId.value) errs.lead = 'Choose the opportunity this activity is for.'
  if (!leadId.value && !f.summary.trim()) errs.summary = 'Write what needs to happen.'
  if (!r.ok) { errors.value = errs; return }
  emit('done', leadId.value)
}
const quick = [['Today', 0], ['Tomorrow', 1], ['In 3 days', 3], ['Next week', 7]]
</script>

<template>
  <BoDialog title="Schedule activity" :description="lead ? `Plan the next step for ${lead.brokerage}. It shows on the card until it is marked done.` : 'Plan the next step for a customer. It shows on their card and in Activities until it is marked done.'" @close="emit('close')">
    <template v-if="pickLead">
      <div>
        <label class="bo-lbl" for="s-cust">Customer <span class="req">*</span></label>
        <select id="s-cust" v-model="customer" class="bo-in" :class="{ err: errors.customer }" :aria-invalid="errors.customer ? 'true' : undefined">
          <option value="" disabled>Select a customer</option>
          <option v-for="c in customers" :key="c.name" :value="c.name">{{ c.name }}{{ c.all > 1 ? ` · ${c.all} opportunities` : '' }}</option>
        </select>
        <div v-if="errors.customer" class="bo-err" role="alert">{{ errors.customer }}</div>
        <div v-else class="bo-hint">Customers with at least one open opportunity.</div>
      </div>
      <div v-if="customer">
        <label class="bo-lbl" for="s-opp">Opportunity <span class="req">*</span></label>
        <select id="s-opp" v-model="leadId" class="bo-in" :class="{ err: errors.lead }" :aria-invalid="errors.lead ? 'true' : undefined" @change="clear('lead')">
          <option value="" disabled>Select an opportunity</option>
          <option v-for="o in opps" :key="o.id" :value="o.id" :disabled="!isOpen(o)">{{ o.id }} · {{ stageById(o.stage).label }} · {{ valueShort(store.valueOf(o.id)) }} · {{ o.operator ? operatorById(o.operator).name : 'No owner' }}</option>
        </select>
        <div v-if="errors.lead" class="bo-err" role="alert">{{ errors.lead }}</div>
        <div v-else-if="lead" class="bo-hint">{{ lead.first }} {{ lead.last }} · {{ lead.agents }} agents · {{ lead.offices }} offices</div>
        <div v-else class="bo-hint">Won and lost opportunities are closed and can't get new activities.</div>
      </div>
    </template>
    <div v-else-if="lead" class="bo-file">
      <span class="bo-opp-main">
        <span class="bo-rowflex" style="gap: 8px"><strong>{{ lead.brokerage }}</strong><span class="bo-mono bo-hint">{{ lead.id }}</span><span class="bo-pill" :class="stageById(lead.stage).tone">{{ stageById(lead.stage).label }}</span></span>
        <span class="bo-hint">{{ lead.first }} {{ lead.last }} · {{ lead.agents }} agents</span>
      </span>
    </div>
    <div>
      <span class="bo-lbl">Type</span>
      <div class="bo-segs compact" role="group" aria-label="Activity type">
        <button v-for="t in TODO_TYPES" :key="t.id" type="button" class="bo-seg" :class="{ on: f.type === t.id }" :aria-pressed="f.type === t.id" @click="f.type = t.id">{{ t.label }}</button>
      </div>
    </div>
    <div>
      <label class="bo-lbl" for="s-sum">Summary <span class="req">*</span></label>
      <input id="s-sum" v-model="f.summary" class="bo-in" :class="{ err: errors.summary }" type="text" maxlength="120" placeholder="For example: confirm seat count and SSO" :aria-invalid="errors.summary ? 'true' : undefined" @input="clear('summary')" />
      <div v-if="errors.summary" class="bo-err" role="alert">{{ errors.summary }}</div>
    </div>
    <div>
      <div class="bo-form2">
        <div>
          <label class="bo-lbl" for="s-due">Due date <span class="req">*</span></label>
          <input id="s-due" v-model="f.due" class="bo-in" :class="{ err: errors.due }" type="date" :min="TODAY" :aria-invalid="errors.due ? 'true' : undefined" @input="clear('due')" />
        </div>
        <div>
          <label class="bo-lbl" for="s-time">Time</label>
          <input id="s-time" v-model="f.time" class="bo-in" type="time" @input="clear('due')" />
        </div>
      </div>
      <div class="bo-rowflex" style="gap: 6px; margin-top: 6px">
        <button v-for="[l, d] in quick" :key="l" type="button" class="bo-btn sm" :class="{ pri: f.due === addDays(TODAY, d) }" @click="f.due = addDays(TODAY, d); clear('due')">{{ l }}</button>
      </div>
      <div v-if="errors.due" class="bo-err" role="alert">{{ errors.due }}</div>
    </div>
    <div>
      <label class="bo-lbl" for="s-who">Assigned to <span class="req">*</span></label>
      <select id="s-who" v-model="f.assignee" class="bo-in" :class="{ err: errors.assignee }" :aria-invalid="errors.assignee ? 'true' : undefined" @change="clear('assignee')">
        <option value="" disabled>Select an operator</option>
        <option v-for="o in OPERATORS" :key="o.id" :value="o.id">{{ o.name }}</option>
      </select>
      <div v-if="errors.assignee" class="bo-err" role="alert">{{ errors.assignee }}</div>
    </div>
    <template #footer><button class="bo-btn" @click="emit('close')">Cancel</button><button class="bo-btn pri" @click="save">Schedule</button></template>
  </BoDialog>
</template>
