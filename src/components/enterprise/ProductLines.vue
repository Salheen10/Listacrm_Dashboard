<script setup>
// Product lines of an opportunity or quotation: product → billing (monthly | annual) → quantity → (quotation only) discount % or $.
// Used by New opportunity, Edit products and the quotation, so the three always agree.
import { computed } from 'vue'
import { PRODUCTS, productById, linesTotals, lineDiscount, seatsOf, priceLabel, INTERVALS, DISC_TYPES } from '../../data/enterprise'
import { usd } from '../../utils/format'

const props = defineProps({
  modelValue: { type: Array, required: true },
  errors: { type: Object, default: () => ({}) },
  showTotal: { type: Boolean, default: true },
  discount: { type: Boolean, default: false } // per-line discount column (quotations)
})
const emit = defineEmits(['update:modelValue'])
const lines = computed(() => props.modelValue)
const plans = PRODUCTS.filter(p => p.kind === 'plan'), addons = PRODUCTS.filter(p => p.kind === 'addon')
const used = id => lines.value.some(l => l.id === id)
const hasPlan = computed(() => lines.value.some(l => l.id && productById(l.id).kind === 'plan'))
const update = (i, patch) => emit('update:modelValue', lines.value.map((l, j) => (j === i ? { ...l, ...patch } : l)))
const remove = i => emit('update:modelValue', lines.value.filter((_, j) => j !== i))
// A new line takes the billing of the previous line (usually the whole offer is billed the same way)
const add = () => emit('update:modelValue', [...lines.value, { id: '', qty: 1, interval: (lines.value[lines.value.length - 1] || {}).interval || 'monthly' }])
const valid = l => l.id && Number.isInteger(l.qty) && l.qty > 0
const totals = computed(() => linesTotals(lines.value.filter(valid)))
const seats = computed(() => seatsOf(lines.value.filter(l => l.id)))
const k = l => INTERVALS[l.interval || 'monthly'].k
const per = l => (l.interval === 'annual' ? 'yr' : 'mo')
const unit = l => (l.id ? `${usd(productById(l.id).price * 100 * k(l))} / ${per(l)}` : '—')
const gross = l => productById(l.id).price * 100 * k(l) * l.qty
const disc = l => (props.discount && valid(l) ? lineDiscount(l, gross(l)) : 0)
const amount = l => (valid(l) ? usd(gross(l) - disc(l)) : '—')
</script>

<template>
  <div class="bo-plines" :class="{ 'with-disc': discount }">
    <div class="bo-plines-head" aria-hidden="true"><span>Product</span><span>Billing</span><span>Qty</span><span class="bo-num">Unit price</span><span v-if="discount">Discount</span><span class="bo-num">Amount</span><span></span></div>
    <div v-for="(l, i) in lines" :key="i" class="bo-pline">
      <select class="bo-in" :class="{ err: errors['line' + i] && !l.id }" :aria-label="`Product ${i + 1}`" :value="l.id" @change="update(i, { id: $event.target.value })">
        <option value="" disabled>Choose a product</option>
        <optgroup label="Plan (one per opportunity)">
          <option v-for="p in plans" :key="p.id" :value="p.id" :disabled="l.id !== p.id && (used(p.id) || hasPlan)">{{ p.label }} · {{ p.includes }} seat{{ p.includes === 1 ? '' : 's' }} included</option>
        </optgroup>
        <optgroup label="Add-ons">
          <option v-for="p in addons" :key="p.id" :value="p.id" :disabled="l.id !== p.id && used(p.id)">{{ p.label }}</option>
        </optgroup>
      </select>
      <select class="bo-in" :aria-label="`Billing ${i + 1}`" :value="l.interval || 'monthly'" @change="update(i, { interval: $event.target.value })">
        <option v-for="(v, key) in INTERVALS" :key="key" :value="key">{{ v.label }}</option>
      </select>
      <input class="bo-in" :class="{ err: errors['line' + i] && l.id }" type="number" min="1" max="5000" step="1" :aria-label="`Quantity ${i + 1}`" :value="l.qty" @input="update(i, { qty: $event.target.value === '' ? '' : Number($event.target.value) })" />
      <span class="bo-num bo-hint">{{ unit(l) }}</span>
      <div v-if="discount" class="bo-disc">
        <input class="bo-in" :class="{ err: errors['disc' + i] }" type="number" min="0" step="any" placeholder="0" :aria-label="`Discount ${i + 1}`" :aria-invalid="errors['disc' + i] ? 'true' : undefined" :value="l.disc ?? ''" @input="update(i, { disc: $event.target.value === '' ? '' : Number($event.target.value), discType: l.discType || 'pct' })" />
        <select class="bo-in" :aria-label="`Discount type ${i + 1}`" :title="DISC_TYPES[l.discType || 'pct'].name" :value="l.discType || 'pct'" @change="update(i, { discType: $event.target.value })">
          <option v-for="(v, key) in DISC_TYPES" :key="key" :value="key">{{ v.label }}</option>
        </select>
      </div>
      <strong class="bo-num">{{ amount(l) }}<span v-if="disc(l)" class="bo-was">{{ usd(gross(l)) }}</span></strong>
      <button class="bo-iconbtn sm" type="button" :aria-label="`Remove product ${i + 1}`" :disabled="lines.length === 1" @click="remove(i)">×</button>
      <div v-if="errors['line' + i] || errors['disc' + i]" class="bo-err" role="alert" style="grid-column: 1 / -1">{{ errors['line' + i] || `Discount: ${errors['disc' + i]}` }}</div>
    </div>
    <div class="bo-between" style="align-items: center">
      <button class="bo-btn sm" type="button" @click="add">+ Add product</button>
      <span v-if="showTotal" class="bo-hint">{{ seats }} seats · <strong style="color: var(--bo-text)">{{ priceLabel(totals, usd) }}</strong></span>
    </div>
    <div class="bo-hint">Annual = 10 × monthly (2 months free).<template v-if="discount"> Discount is per line: a percent, or an amount in $ off that line for its billing period.</template></div>
    <div v-if="errors.lines" class="bo-err" role="alert">{{ errors.lines }}</div>
  </div>
</template>
