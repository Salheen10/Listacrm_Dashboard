<script setup>
// New opportunity (manual): the Enterprise plan form fields + source, owner, priority and product lines.
import { computed, reactive, ref, watch } from 'vue'
import BoDialog from '../BoDialog.vue'
import PhoneInput from '../PhoneInput.vue'
import ProductLines from './ProductLines.vue'
import { useEnterpriseStore } from '../../store/enterprise'
import { COUNTRIES, MANUAL_SOURCES, OPERATORS, defaultLines, stageById, TODAY, addDays } from '../../data/enterprise'

const emit = defineEmits(['close', 'created', 'open'])
const store = useEnterpriseStore()
const f = reactive({ first: '', last: '', email: '', country: '', brokerage: '', brokerEmail: '', phone: '', phoneCountry: '', offices: '', agents: '', source: 'Sales call', operator: '', priority: 0, notes: '', expectedClose: addDays(TODAY, 30), products: defaultLines(0) })
const tried = ref(false)
const num = v => (v === '' || v == null ? NaN : Number(v))
const payload = computed(() => ({ ...f, offices: num(f.offices), agents: num(f.agents), products: f.products.map(l => ({ ...l, qty: l.qty === '' ? NaN : l.qty })) }))
const check = computed(() => store.validateLead(payload.value))
const err = k => (tried.value ? check.value.errors[k] : '')
const lineErrs = computed(() => (tried.value ? check.value.errors : {}))
const dup = computed(() => check.value.warnings.duplicate && store.lead(check.value.warnings.duplicate))
const dupAll = computed(() => (dup.value ? store.opportunitiesOf(dup.value.brokerage) : []))
// The phone's country code follows the country until the user picks another one
let codePicked = false
watch(() => f.country, c => { if (!codePicked) f.phoneCountry = c })
const pickCode = c => { codePicked = true; f.phoneCountry = c }
// Suggest seats from the number of agents (Enterprise includes 20) until the user edits products
let touched = false
const onAgents = () => { if (touched) return; const a = num(f.agents); f.products = defaultLines(Number.isInteger(a) ? a : 0) }
const onProducts = v => { touched = true; f.products = v }
const save = () => {
  tried.value = true
  const r = store.createLead(payload.value)
  if (r.ok) emit('created', r.id)
}
</script>

<template>
  <BoDialog title="New opportunity" description="For requests that did not come through the Enterprise plan form, such as a sales call, referral or event." wide @close="emit('close')">
    <div v-if="dup" class="bo-banner warn" role="status" style="margin: 0">
      <template v-if="dupAll.length > 1"><strong>{{ dup.brokerage }}</strong> already has {{ dupAll.length }} opportunities:
        <template v-for="(o, i) in dupAll" :key="o.id">{{ i ? ', ' : ' ' }}<button class="bo-link" type="button" @click="emit('open', o.id)">{{ o.id }}</button> ({{ stageById(o.stage).label }})</template>.
        Open one, or continue if this is a separate deal.</template>
      <template v-else>A similar opportunity exists: <strong>{{ dup.brokerage }}</strong> ({{ dup.id }}, {{ dup.first }} {{ dup.last }} · {{ stageById(dup.stage).label }}).
        <button class="bo-link" type="button" @click="emit('open', dup.id)">Open it</button>, or continue if this is a separate deal.</template>
    </div>

    <h3 class="bo-h3">Contact</h3>
    <div class="bo-form2">
      <div><label class="bo-lbl" for="n-first">First name <span class="req">*</span></label><input id="n-first" v-model="f.first" class="bo-in" :class="{ err: err('first') }" :aria-invalid="err('first') ? 'true' : undefined" /><div v-if="err('first')" class="bo-err" role="alert">{{ err('first') }}</div></div>
      <div><label class="bo-lbl" for="n-last">Last name <span class="req">*</span></label><input id="n-last" v-model="f.last" class="bo-in" :class="{ err: err('last') }" :aria-invalid="err('last') ? 'true' : undefined" /><div v-if="err('last')" class="bo-err" role="alert">{{ err('last') }}</div></div>
      <div><label class="bo-lbl" for="n-email">Email address <span class="req">*</span></label><input id="n-email" v-model="f.email" class="bo-in" type="email" :class="{ err: err('email') }" :aria-invalid="err('email') ? 'true' : undefined" /><div v-if="err('email')" class="bo-err" role="alert">{{ err('email') }}</div></div>
      <div><label class="bo-lbl" for="n-country">Country <span class="req">*</span></label>
        <select id="n-country" v-model="f.country" class="bo-in" :class="{ err: err('country') }" :aria-invalid="err('country') ? 'true' : undefined"><option value="" disabled>Select a country</option><option v-for="c in COUNTRIES" :key="c.code" :value="c.code">{{ c.name }}</option></select>
        <div v-if="err('country')" class="bo-err" role="alert">{{ err('country') }}</div></div>
    </div>

    <h3 class="bo-h3">Brokerage</h3>
    <div class="bo-form2">
      <div><label class="bo-lbl" for="n-brk">Brokerage name <span class="req">*</span></label><input id="n-brk" v-model="f.brokerage" class="bo-in" :class="{ err: err('brokerage') }" :aria-invalid="err('brokerage') ? 'true' : undefined" /><div v-if="err('brokerage')" class="bo-err" role="alert">{{ err('brokerage') }}</div></div>
      <div><label class="bo-lbl" for="n-bem">Broker contact email <span class="req">*</span></label><input id="n-bem" v-model="f.brokerEmail" class="bo-in" type="email" :class="{ err: err('brokerEmail') }" :aria-invalid="err('brokerEmail') ? 'true' : undefined" /><div v-if="err('brokerEmail')" class="bo-err" role="alert">{{ err('brokerEmail') }}</div></div>
      <div><label class="bo-lbl" for="n-phone">Broker contact phone <span class="req">*</span></label>
        <PhoneInput id="n-phone" v-model="f.phone" :country="f.phoneCountry" :invalid="!!err('phone')" @update:country="pickCode" />
        <div v-if="err('phone')" class="bo-err" role="alert">{{ err('phone') }}</div><div v-else class="bo-hint" style="margin-top: 4px">The code follows the country above; change it if the number is from another country.</div></div>
      <div class="bo-form2" style="gap: 12px">
        <div><label class="bo-lbl" for="n-off">Offices <span class="req">*</span></label><input id="n-off" v-model="f.offices" class="bo-in" type="number" min="1" step="1" :class="{ err: err('offices') }" :aria-invalid="err('offices') ? 'true' : undefined" /><div v-if="err('offices')" class="bo-err" role="alert">{{ err('offices') }}</div></div>
        <div><label class="bo-lbl" for="n-ag">Agents <span class="req">*</span></label><input id="n-ag" v-model="f.agents" class="bo-in" type="number" min="1" step="1" :class="{ err: err('agents') }" :aria-invalid="err('agents') ? 'true' : undefined" @input="onAgents" /><div v-if="err('agents')" class="bo-err" role="alert">{{ err('agents') }}</div></div>
      </div>
    </div>

    <div class="bo-between" style="align-items: baseline">
      <h3 class="bo-h3">Products <span class="req" style="color: var(--bo-bad)">*</span></h3>
      <span class="bo-hint">One plan + any add-ons. Seats follow the agents until you edit them.</span>
    </div>
    <ProductLines :model-value="f.products" :errors="lineErrs" @update:model-value="onProducts" />
    <div v-if="check.warnings.seats && !lineErrs.lines" class="bo-warnmsg">{{ check.warnings.seats }}</div>

    <h3 class="bo-h3">Opportunity</h3>
    <div class="bo-form2">
      <div><label class="bo-lbl" for="n-src">Source <span class="req">*</span></label><select id="n-src" v-model="f.source" class="bo-in"><option v-for="s in MANUAL_SOURCES" :key="s" :value="s">{{ s }}</option></select></div>
      <div><label class="bo-lbl" for="n-op">Owner</label><select id="n-op" v-model="f.operator" class="bo-in"><option value="">Assign later</option><option v-for="o in OPERATORS" :key="o.id" :value="o.id">{{ o.name }}</option></select></div>
      <div>
        <label class="bo-lbl" for="n-close">Expected close <span class="req">*</span></label>
        <input id="n-close" v-model="f.expectedClose" class="bo-in" :class="{ err: err('expectedClose') }" type="date" :min="TODAY" :aria-invalid="err('expectedClose') ? 'true' : undefined" />
        <div v-if="err('expectedClose')" class="bo-err" role="alert">{{ err('expectedClose') }}</div>
        <div v-else class="bo-hint">When you expect the broker to decide. 30 days from today by default.</div>
      </div>
    </div>
    <div><label class="bo-lbl" for="n-notes">Notes</label><textarea id="n-notes" v-model="f.notes" class="bo-in" rows="3" placeholder="Add details about this opportunity …"></textarea></div>
    <template #footer>
      <button class="bo-btn" @click="emit('close')">Cancel</button>
      <button class="bo-btn pri" @click="save">Create opportunity</button>
    </template>
  </BoDialog>
</template>
