<script setup>
// Row actions (three dots), the one pattern for table rows with three or more actions.
// One or two actions in a row = plain buttons. Three or more = this menu.
// The menu opens as fixed so a scrolling table never clips it. Items: { key, label, hint, danger, disabled, sep }.
import { ref, nextTick, onBeforeUnmount } from 'vue'

const props = defineProps({
  label: { type: String, required: true }, // e.g. "Actions for Priya Raman"
  title: { type: String, default: '' }, // small header in the menu, e.g. the user's name
  items: { type: Array, required: true }
})
const emit = defineEmits(['select'])

const btn = ref(null)
const menu = ref(null)
const pos = ref(null)
const W = 264

const close = () => {
  pos.value = null
  document.removeEventListener('click', onDoc, true)
  document.removeEventListener('keydown', onKey)
  window.removeEventListener('scroll', close, true)
  window.removeEventListener('resize', close)
}
const onDoc = e => { if (!btn.value?.contains(e.target) && !menu.value?.contains(e.target)) close() }
const onKey = e => { if (e.key === 'Escape') { close(); btn.value?.focus() } }

const toggle = async () => {
  if (pos.value) return close()
  const b = btn.value.getBoundingClientRect()
  pos.value = { left: Math.max(8, Math.min(b.right - W, window.innerWidth - W - 8)), top: b.bottom + 6 }
  document.addEventListener('click', onDoc, true)
  document.addEventListener('keydown', onKey)
  window.addEventListener('scroll', close, true)
  window.addEventListener('resize', close)
  await nextTick()
  // Open upward when there is no room below
  const h = menu.value?.offsetHeight || 0
  if (b.bottom + 6 + h > window.innerHeight - 8) pos.value = { ...pos.value, top: Math.max(8, b.top - h - 6) }
  menu.value?.querySelector('button:not(:disabled)')?.focus()
}
const pick = it => { if (it.disabled) return; close(); emit('select', it.key) }

onBeforeUnmount(close)
</script>

<template>
  <button ref="btn" type="button" class="bo-iconbtn bo-kebab" :aria-label="props.label" aria-haspopup="menu" :aria-expanded="!!pos" @click.stop="toggle">
    <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" /></svg>
  </button>
  <Teleport to="body">
    <div v-if="pos" ref="menu" class="bo-menu bo-rowmenu" role="menu" :aria-label="props.label" :style="{ left: pos.left + 'px', top: pos.top + 'px', width: W + 'px' }" @click.stop>
      <div v-if="props.title" class="bo-menu-head">{{ props.title }}</div>
      <template v-for="it in props.items" :key="it.key">
        <div v-if="it.sep" class="bo-menu-sep"></div>
        <button role="menuitem" :disabled="it.disabled" @click="pick(it)">
          <span><strong :class="{ 'bo-dangertext': it.danger }">{{ it.label }}</strong><span v-if="it.hint" class="bo-hint">{{ it.hint }}</span></span>
        </button>
      </template>
    </div>
  </Teleport>
</template>
