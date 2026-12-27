<script setup>
// An icon from icons.js in the colour of the text. Decorative by default (hidden from assistive tech);
// pass `label` when the icon is the only thing that carries the meaning.
import { ICONS } from './icons.js'

defineProps({
  name: { type: String, required: true, validator: (v) => Object.hasOwn(ICONS, v) },
  size: { type: Number, default: 20 },
  label: { type: String, default: null },
})
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    class="inline-block shrink-0"
    :role="label ? 'img' : null"
    :aria-label="label"
    :aria-hidden="label ? null : 'true'"
  >
    <path v-if="ICONS[name].fill" :d="ICONS[name].fill" fill="currentColor" />
    <path
      v-if="ICONS[name].line"
      :d="ICONS[name].line"
      stroke="currentColor"
      :stroke-width="ICONS[name].width ?? 2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</template>
