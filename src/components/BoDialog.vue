<script setup>
// Design system: Dialog. Modal on a dimmed overlay; Esc and Close dismiss; focus starts inside.
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'

const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  destructive: { type: Boolean, default: false },
  wide: { type: Boolean, default: false },
  xwide: { type: Boolean, default: false }
})
const emit = defineEmits(['close'])
const box = ref(null)
const titleId = useId(), descId = useId()
let last = null
const onKey = e => {
  if (e.key === 'Escape') emit('close')
  if (e.key === 'Tab' && box.value) {
    const f = [...box.value.querySelectorAll('button, select, input, textarea, [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled)
    if (!f.length) return
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
  }
}
onMounted(() => {
  last = document.activeElement
  document.addEventListener('keydown', onKey)
  nextTick(() => { const first = box.value?.querySelector('select, input, textarea, button:not(.bo-dialog-x)'); (first || box.value)?.focus() })
})
onBeforeUnmount(() => { document.removeEventListener('keydown', onKey); last?.focus?.() })
</script>

<template>
  <div class="bo-scrim top" @click="emit('close')"></div>
  <div ref="box" class="bo-dialog" :class="{ destructive: props.destructive, wide: props.wide, xwide: props.xwide }" role="dialog" aria-modal="true" :aria-labelledby="titleId" :aria-describedby="description ? descId : undefined" tabindex="-1">
    <div class="bo-dialog-head">
      <h2 :id="titleId" class="bo-h3">{{ title }}</h2>
      <button class="bo-iconbtn bo-dialog-x" aria-label="Close" @click="emit('close')">
        <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>
    <p v-if="description" :id="descId" class="bo-dialog-desc">{{ description }}</p>
    <div class="bo-dialog-body"><slot /></div>
    <div class="bo-dialog-foot"><slot name="footer" /></div>
  </div>
</template>
