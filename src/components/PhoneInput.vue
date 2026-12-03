<script setup>
// Phone field: country code picker (flag + code) next to the number.
// v-model = number, v-model:country = ISO code of the dialing country.
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import Flag from './Flag.vue'
import { COUNTRIES, countryByCode } from '../data/enterprise'

const props = defineProps({
  modelValue: { type: String, default: '' },
  country: { type: String, default: '' },
  id: { type: String, default: undefined },
  invalid: { type: Boolean, default: false },
  placeholder: { type: String, default: 'Phone number' }
})
const emit = defineEmits(['update:modelValue', 'update:country'])
const open = ref(false), alignRight = ref(false), active = ref(0), root = ref(null), list = ref(null), btn = ref(null)
const cur = computed(() => countryByCode(props.country))

const onDoc = e => { if (root.value && !root.value.contains(e.target)) close() }
const show = async () => {
  // Open toward the side with room (inside a dialog, or the window)
  const box = root.value.getBoundingClientRect(), edge = (root.value.closest('.bo-dialog') || document.documentElement).getBoundingClientRect().right
  alignRight.value = box.left + 280 > edge - 8
  open.value = true
  active.value = Math.max(0, COUNTRIES.findIndex(c => c.code === props.country))
  document.addEventListener('mousedown', onDoc)
  await nextTick(); list.value?.children[active.value]?.focus()
}
const close = (refocus = false) => { open.value = false; document.removeEventListener('mousedown', onDoc); if (refocus) btn.value?.focus() }
const pick = c => { emit('update:country', c.code); close(true) }
const move = d => { active.value = (active.value + d + COUNTRIES.length) % COUNTRIES.length; list.value?.children[active.value]?.focus() }
onBeforeUnmount(() => document.removeEventListener('mousedown', onDoc))
</script>

<template>
  <div ref="root" class="bo-phone" :class="{ err: invalid }">
    <button ref="btn" type="button" class="bo-in bo-phone-code" aria-haspopup="listbox" :aria-expanded="open" :aria-label="cur ? `Country code ${cur.dial}, ${cur.name}. Change` : 'Choose country code'" @click="open ? close() : show()" @keydown.down.prevent="show()">
      <Flag :code="country" />
      <span>{{ cur ? cur.dial : '+…' }}</span>
      <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true" style="width: 14px; height: 14px"><path d="M6 9l6 6 6-6" /></svg>
    </button>
    <input :id="id" class="bo-in" :class="{ err: invalid }" type="tel" dir="ltr" :value="modelValue" :placeholder="placeholder" :aria-invalid="invalid ? 'true' : undefined" @input="emit('update:modelValue', $event.target.value)" />
    <ul v-if="open" ref="list" class="bo-menu bo-phone-menu" :class="{ right: alignRight }" role="listbox" aria-label="Country code" @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.esc.prevent="close(true)" @keydown.tab="close()">
      <li v-for="(c, i) in COUNTRIES" :key="c.code" role="option" tabindex="-1" :aria-selected="c.code === country" :class="{ on: c.code === country }" @click="pick(c)" @keydown.enter.prevent="pick(c)" @keydown.space.prevent="pick(c)" @focus="active = i">
        <Flag :code="c.code" /><span class="bo-phone-dial">{{ c.dial }}</span><span class="bo-phone-name">{{ c.name }}</span>
      </li>
    </ul>
  </div>
</template>
