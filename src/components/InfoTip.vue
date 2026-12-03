<script setup>
// Small "i" button with a tooltip. Opens on hover and keyboard focus, toggles on click or tap, closes on Escape.
// The bubble is rendered on <body> with fixed positioning, so cards with overflow: hidden never clip it.
import { nextTick, onBeforeUnmount, ref, useId } from 'vue'

const props = defineProps({
  text: { type: String, required: true },
  label: { type: String, default: 'More information' },
  align: { type: String, default: 'left' } // left | right | center: which edge of the button the bubble lines up with
})
const open = ref(false)
const id = useId()
const btn = ref(null)
const tip = ref(null)
const pos = ref({ top: 0, left: 0, arrow: 13, below: true })

const place = () => {
  if (!btn.value || !tip.value) return
  const b = btn.value.getBoundingClientRect()
  const w = tip.value.offsetWidth, h = tip.value.offsetHeight
  const vw = window.innerWidth, vh = window.innerHeight, m = 8
  let left = props.align === 'right' ? b.right + 8 - w : props.align === 'center' ? b.left + b.width / 2 - w / 2 : b.left - 8
  left = Math.max(m, Math.min(left, vw - w - m))
  const below = b.bottom + 8 + h <= vh - m || b.top - 8 - h < m
  const top = below ? b.bottom + 8 : b.top - 8 - h
  // arrow points at the button centre wherever the bubble ended up
  const arrow = Math.max(10, Math.min(b.left + b.width / 2 - left - 5, w - 20))
  pos.value = { top, left, arrow, below }
}
const onScroll = () => { if (open.value) place() }
const show = async () => {
  open.value = true
  await nextTick(); place()
  window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', onScroll)
}
const hide = () => {
  open.value = false
  window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onScroll)
}
const toggle = () => (open.value ? hide() : show())
onBeforeUnmount(hide)
</script>

<template>
  <span class="bo-tipwrap" @mouseenter="show" @mouseleave="hide">
    <button
      ref="btn"
      type="button"
      class="bo-info sm"
      :aria-label="label"
      :aria-describedby="open ? id : undefined"
      :aria-expanded="open"
      @focus="show"
      @blur="hide"
      @click.stop="toggle"
      @keydown.esc="hide"
    >i</button>
    <Teleport to="body">
      <span
        v-if="open" :id="id" ref="tip" role="tooltip" class="bo-tip bo-tip-float" :class="{ above: !pos.below }"
        :style="{ top: pos.top + 'px', left: pos.left + 'px', '--arrow': pos.arrow + 'px' }"
      >{{ text }}</span>
    </Teleport>
  </span>
</template>
