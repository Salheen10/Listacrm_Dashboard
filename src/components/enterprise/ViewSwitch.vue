<script setup>
// Kanban / List / Activities switch at the top of the Enterprise toolbar.
defineProps({ modelValue: { type: String, required: true } })
const emit = defineEmits(['update:modelValue'])
const VIEWS = [
  ['kanban', 'Kanban', 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z'],
  ['list', 'List', 'M4 6h16M4 12h16M4 18h16'],
  ['activities', 'Activities', 'M8 6h12M8 12h12M8 18h12M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2']
]
</script>

<template>
  <div class="bo-segs compact" role="group" aria-label="View">
    <button v-for="[k, label, d] in VIEWS" :key="k" class="bo-seg" :class="{ on: modelValue === k }" :aria-pressed="modelValue === k" @click="emit('update:modelValue', k)">
      <svg class="bo-ic" viewBox="0 0 24 24" aria-hidden="true" style="width: 16px; height: 16px; vertical-align: -3px; margin-right: 6px"><path :d="d" /></svg>{{ label }}
    </button>
  </div>
</template>
