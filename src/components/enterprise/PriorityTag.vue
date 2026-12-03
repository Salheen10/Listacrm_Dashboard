<script setup>
// Opportunity priority as a tag (Figma: "Priority tag" Size=Default|Small + "Priority menu").
// Click the tag to pick High, Warm or Cold; "Clear priority" removes it.
// small: card size, no chevron, and nothing is shown until a priority is set.
import { computed, onBeforeUnmount, ref } from 'vue'
import { PRIORITIES, priorityOf } from '../../data/enterprise'

const props = defineProps({ value: { type: Number, default: 0 }, small: { type: Boolean, default: false } })
const emit = defineEmits(['set'])
const p = computed(() => priorityOf(props.value))
const menu = ref(null)
const btn = ref(null)
const close = () => { menu.value = null; off() }
const onDoc = e => { if (!e.target.closest('.bo-priomenu') && e.target !== btn.value && !btn.value?.contains(e.target)) close() }
const onKey = e => { if (e.key === 'Escape') { close(); btn.value?.focus() } }
const on = () => { document.addEventListener('mousedown', onDoc); document.addEventListener('keydown', onKey); window.addEventListener('scroll', close, true) }
const off = () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', close, true) }
const toggle = () => {
  if (menu.value) return close()
  const r = btn.value.getBoundingClientRect()
  const h = 220
  menu.value = { x: Math.min(r.left, window.innerWidth - 250), y: r.bottom + h + 6 > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6 }
  on()
}
const pick = v => { close(); if (v !== props.value) emit('set', v) }
onBeforeUnmount(off)
</script>

<template>
  <button
    v-if="p || !small" ref="btn" type="button" class="bo-prio" :class="[p ? p.id : 'none', { sm: small }]"
    :aria-haspopup="'menu'" :aria-expanded="!!menu" :aria-label="`Priority: ${p ? p.label : 'none'}. Change priority`" @click.stop="toggle"
  >{{ p ? p.label : 'No priority' }}<svg v-if="!small" class="bo-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
  <Teleport to="body">
    <div v-if="menu" class="bo-menu bo-priomenu" role="menu" aria-label="Priority" :style="{ position: 'fixed', left: menu.x + 'px', top: menu.y + 'px', right: 'auto', minWidth: '220px' }" @click.stop>
      <div class="bo-menu-head">Priority</div>
      <button v-for="o in PRIORITIES" :key="o.id" role="menuitemradio" :aria-checked="value === o.v" :class="{ cur: value === o.v }" @click="pick(o.v)">
        <span><strong>{{ o.label }}</strong><span class="bo-hint">{{ o.help }}</span></span>
      </button>
      <button v-if="value" role="menuitem" @click="pick(0)"><strong>Clear priority</strong></button>
    </div>
  </Teleport>
</template>
