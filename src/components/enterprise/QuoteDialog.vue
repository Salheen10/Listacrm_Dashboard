<script setup>
// New / edit Enterprise quotation, two ways: build it here (Lista generates the PDF) or upload a file made
// outside Lista and enter only its total value, billing period and discount, so the opportunity value and reports stay right.
import { computed, reactive, ref } from 'vue'
import BoDialog from '../BoDialog.vue'
import { useEnterpriseStore } from '../../store/enterprise'
import { quoteTotals, priceLabel, TODAY, addDays, QUOTE_FILE_RULES, fileSize, INTERVALS, DISC_TYPES } from '../../data/enterprise'
import ProductLines from './ProductLines.vue'
import { usd } from '../../utils/format'

const props = defineProps({ leadId: { type: String, required: true }, quoteId: { type: String, default: null } })
const emit = defineEmits(['close', 'saved'])
const store = useEnterpriseStore()
const lead = computed(() => store.lead(props.leadId))
const src = props.quoteId ? store.quote(props.quoteId) : null
// New quotations start from the opportunity's products, so both always agree.
const f = reactive(src
  ? { id: src.id, leadId: src.leadId, source: src.source || 'built', doc: src.doc ? { ...src.doc } : null, lines: src.lines.length ? src.lines.map(x => ({ ...x })) : lead.value.products.map(x => ({ ...x })), value: src.value ? { ...src.value, disc: src.value.disc || '' } : { amount: '', interval: 'monthly', disc: '', discType: 'pct' }, validUntil: src.validUntil, note: src.note || '' }
  : { id: null, leadId: props.leadId, source: 'built', doc: null, lines: lead.value.products.map(x => ({ ...x })), value: { amount: '', interval: 'monthly', disc: '', discType: 'pct' }, validUntil: addDays(TODAY, 30), note: '' })
const subtitle = computed(() => `For ${lead.value.brokerage} · ${lead.value.agents} agents across ${lead.value.offices} offices.` + (f.source === 'built' ? " Starts from the opportunity's products." : ''))
const MODES = [['built', 'Build in Lista'], ['upload', 'Upload a file']]
const docInput = ref(null), dragDoc = ref(false)
const pickDoc = list => { const file = list && list[0]; if (file) f.doc = { name: file.name, size: file.size, file } }
const docExt = computed(() => (f.doc ? (f.doc.name.split('.').pop() || '').toLowerCase() : ''))
const tried = ref(false)
const clean = () => ({ ...f, lines: f.lines.map(l => ({ ...l, qty: l.qty === '' ? NaN : l.qty, disc: l.disc === '' || l.disc == null ? 0 : l.disc })), value: { ...f.value, disc: f.value.disc === '' ? 0 : f.value.disc } })
const check = computed(() => store.validateQuote(clean()))
const err = k => (tried.value ? check.value.errors[k] : '')
const lineErrs = computed(() => (tried.value ? check.value.errors : {}))
const totals = computed(() => (f.source === 'upload'
  ? quoteTotals({ source: 'upload', value: { ...f.value, amount: check.value.errors.amount ? 0 : f.value.amount, disc: check.value.errors.disc ? 0 : f.value.disc } })
  : quoteTotals({ ...f, lines: f.lines.filter((l, i) => l.id && Number.isInteger(l.qty) && l.qty > 0 && !check.value.errors['disc' + i]) })))
const save = () => {
  tried.value = true
  const r = store.saveQuote(clean())
  if (r.ok) emit('saved', { id: r.id })
}
</script>

<template>
  <BoDialog :title="src ? `Edit ${src.id}` : 'New quotation'" :description="subtitle" xwide @close="emit('close')">
    <div class="bo-qgrid" style="grid-template-columns: 1fr">
      <div class="bo-stack" style="gap: 12px">
        <div>
          <span id="q-mode" class="bo-lbl">How do you want to make it?</span>
          <div class="bo-segs" role="radiogroup" aria-labelledby="q-mode">
            <button v-for="[k, label] in MODES" :key="k" type="button" class="bo-seg" :class="{ on: f.source === k }" role="radio" :aria-checked="f.source === k" @click="f.source = k">{{ label }}</button>
          </div>
          <div class="bo-hint" style="margin-top: 4px">{{ f.source === 'built' ? 'Lista creates the quotation PDF from the values below.' : 'Upload the quotation you made outside Lista, then enter its total, billing and discount so the opportunity value and reports stay right.' }}</div>
        </div>
        <div v-if="f.source === 'upload'">
          <span class="bo-lbl">Quotation file <span class="req">*</span></span>
          <div v-if="f.doc" class="bo-file">
            <span class="bo-fileic" :class="docExt">{{ docExt.toUpperCase() }}</span>
            <span class="bo-file-name"><strong :title="f.doc.name">{{ f.doc.name }}</strong><span class="bo-hint">{{ fileSize(f.doc.size) }} · kept as is · download it to send</span></span>
            <button class="bo-btn sm" type="button" @click="docInput.click()">Replace</button>
            <button class="bo-iconbtn sm" type="button" :aria-label="`Remove ${f.doc.name}`" @click="f.doc = null">×</button>
          </div>
          <div v-else class="bo-drop" :class="{ on: dragDoc, err: err('doc') }" @dragover.prevent="dragDoc = true" @dragleave="dragDoc = false" @drop.prevent="dragDoc = false; pickDoc($event.dataTransfer.files)">
            <span>Drag the file here or</span>
            <button class="bo-btn sm" type="button" @click="docInput.click()">Choose file</button>
          </div>
          <input ref="docInput" type="file" :accept="QUOTE_FILE_RULES.accept" hidden @change="pickDoc($event.target.files); $event.target.value = ''" />
          <div v-if="err('doc')" class="bo-err" role="alert">{{ err('doc') }}</div>
          <div class="bo-hint" style="margin-top: 4px">One PDF, Word or Excel file · up to {{ QUOTE_FILE_RULES.maxMb }} MB.</div>
        </div>
        <div v-if="f.source === 'upload'" class="bo-qvalue">
          <div>
            <label class="bo-lbl" for="q-amount">Total value (USD) <span class="req">*</span></label>
            <input id="q-amount" v-model.number="f.value.amount" class="bo-in" :class="{ err: err('amount') }" type="number" min="0" step="any" placeholder="0.00" :aria-invalid="err('amount') ? 'true' : undefined" />
            <div v-if="err('amount')" class="bo-err" role="alert">{{ err('amount') }}</div>
            <div v-else class="bo-hint">Before discount, as written in the file.</div>
          </div>
          <div>
            <label class="bo-lbl" for="q-interval">Billing <span class="req">*</span></label>
            <select id="q-interval" v-model="f.value.interval" class="bo-in" :class="{ err: err('interval') }">
              <option v-for="(v, key) in INTERVALS" :key="key" :value="key">{{ v.label }}</option>
            </select>
            <div v-if="err('interval')" class="bo-err" role="alert">{{ err('interval') }}</div>
            <div v-else class="bo-hint">Is the total per month or per year?</div>
          </div>
          <div>
            <label class="bo-lbl" for="q-disc">Discount</label>
            <div class="bo-disc">
              <input id="q-disc" v-model.number="f.value.disc" class="bo-in" :class="{ err: err('disc') }" type="number" min="0" step="any" placeholder="0" :aria-invalid="err('disc') ? 'true' : undefined" />
              <select v-model="f.value.discType" class="bo-in" aria-label="Discount type" :title="DISC_TYPES[f.value.discType].name">
                <option v-for="(v, key) in DISC_TYPES" :key="key" :value="key">{{ v.label }}</option>
              </select>
            </div>
            <div v-if="err('disc')" class="bo-err" role="alert">{{ err('disc') }}</div>
            <div v-else class="bo-hint">A percent, or an amount in $ off the total.</div>
          </div>
          <div v-if="check.warnings.discount" class="bo-warnmsg" style="grid-column: 1 / -1">{{ check.warnings.discount }}</div>
        </div>
        <div v-else>
          <span class="bo-lbl">Products <span class="req">*</span></span>
          <ProductLines v-model="f.lines" :errors="lineErrs" :show-total="false" discount />
          <div v-if="check.warnings.discount" class="bo-warnmsg">{{ check.warnings.discount }}</div>
          <div v-if="check.warnings.seats && !lineErrs.lines" class="bo-warnmsg">{{ check.warnings.seats }}</div>
        </div>
        <div class="bo-form2">
          <div>
            <label class="bo-lbl" for="q-valid">Valid until <span class="req">*</span></label>
            <input id="q-valid" v-model="f.validUntil" class="bo-in" :class="{ err: err('validUntil') }" type="date" :min="addDays(TODAY, 1)" :max="addDays(TODAY, 90)" :aria-invalid="err('validUntil') ? 'true' : undefined" />
            <div v-if="err('validUntil')" class="bo-err" role="alert">{{ err('validUntil') }}</div>
          </div>
        </div>
        <div>
          <label class="bo-lbl" for="q-note">Note to the broker <span v-if="check.warnings.discount" class="req">*</span></label>
          <textarea id="q-note" v-model="f.note" class="bo-in" :class="{ err: err('note') }" rows="3" :placeholder="f.source === 'upload' ? 'Kept with the quotation (your file is sent as is). For example: reason for the discount.' : 'Printed on the PDF. For example: onboarding plan, SSO setup, migration support.'" :aria-invalid="err('note') ? 'true' : undefined"></textarea>
          <div v-if="err('note')" class="bo-err" role="alert">{{ err('note') }}</div>
        </div>
      </div>

      <aside class="bo-qsum" aria-label="Quotation summary">
        <div class="bo-kpi-label">Summary</div>
        <div v-for="l in totals.lines" :key="l.id" class="bo-qline">
          <span><strong>{{ l.desc }}</strong><span class="bo-hint" style="display: block"><template v-if="l.id === 'file'">{{ l.detail }}</template><template v-else>{{ l.qty }} × {{ usd(l.unit) }} / {{ l.per }}</template><template v-if="l.discount"> · <span style="color: var(--bo-good)">{{ l.discLabel }}</span></template></span></span>
          <span>{{ usd(l.gross) }}</span>
        </div>
        <template v-for="[key, label] in [['monthly', 'month'], ['annual', 'year']]" :key="key">
          <template v-if="totals[key].subtotal">
            <div v-if="totals[key].discount" class="bo-qline sub" style="color: var(--bo-good)"><span>{{ f.source === 'upload' ? 'Discount' : `Discounts on ${key} lines` }}</span><span>−{{ usd(totals[key].discount) }}</span></div>
            <div class="bo-qline total"><span>Total / {{ label }}</span><span>{{ usd(totals[key].total) }}</span></div>
          </template>
        </template>
        <div class="bo-hint">Opportunity value <strong style="color: var(--bo-text)">{{ priceLabel(totals, usd) }}</strong></div>
      </aside>
    </div>
    <div class="bo-hint" style="margin-top: -4px">Saved as a draft. Download it, send it to the broker yourself, then click Mark as sent on the Quotations tab.</div>
    <template #footer>
      <button class="bo-btn" @click="emit('close')">Cancel</button>
      <button class="bo-btn pri" @click="save">Save quotation</button>
    </template>
  </BoDialog>
</template>
