<script setup>
// Small "i" button with a tooltip. Opens on hover and keyboard focus, toggles on click or tap, closes on Escape.
import { ref, useId } from 'vue'

defineProps({
  text: { type: String, required: true },
  label: { type: String, default: 'More information' },
  align: { type: String, default: 'left' } // left | right | center: which edge of the button the bubble lines up with
})
const open = ref(false)
const id = useId()
</script>

<template>
  <span class="bo-tipwrap" @mouseenter="open = true" @mouseleave="open = false">
    <button
      type="button"
      class="bo-info sm"
      :aria-label="label"
      :aria-describedby="open ? id : undefined"
      :aria-expanded="open"
      @focus="open = true"
      @blur="open = false"
      @click.stop="open = !open"
      @keydown.esc="open = false"
    >i</button>
    <span v-show="open" :id="id" role="tooltip" class="bo-tip" :class="align">{{ text }}</span>
  </span>
</template>
