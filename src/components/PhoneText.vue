<script setup>
// A phone number as shown everywhere: flag + country code + number (Saudi flag, "+966 55 123 4567").
import Flag from './Flag.vue'
import { countryByCode } from '../data/enterprise'

const props = defineProps({ country: { type: String, default: '' }, number: { type: String, default: '' } })
const c = () => countryByCode(props.country)
</script>

<template>
  <span class="bo-phonetext" :title="c() ? c().name : undefined"><Flag :code="props.country" /><span dir="ltr">{{ c() ? c().dial + ' ' : '' }}{{ props.number }}</span></span>
</template>
