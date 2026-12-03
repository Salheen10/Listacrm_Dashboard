<script setup>
// Country flag (4:3 SVG from flag-icons, MIT; see assets/flags/LICENSE-flag-icons.txt).
// Decorative: the country code or name is always written next to it.
const FLAGS = import.meta.glob('../assets/flags/*.svg', { eager: true, query: '?url', import: 'default' })
const props = defineProps({ code: { type: String, default: '' } })
const src = c => FLAGS[`../assets/flags/${(c || '').toLowerCase()}.svg`]
</script>

<template>
  <img v-if="src(props.code)" class="bo-flag" :src="src(props.code)" alt="" aria-hidden="true" width="20" height="15" />
  <span v-else class="bo-flag empty" aria-hidden="true"></span>
</template>
