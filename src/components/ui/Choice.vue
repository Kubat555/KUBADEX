<script setup>
// One of a list: a real <select> under a face that shows its name and the chosen value. The select lies over the whole face
// and is transparent, so a click anywhere opens the list of the system, and the keyboard works as in any select.
// `label` can be hidden where the values say enough: class="*:first:sr-only".
import { computed } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  label: { type: String, required: true },
  options: { type: Array, required: true }, // [{ value, label }]
})
const chosen = defineModel({ type: [String, Number, Boolean], default: null })

const shown = computed(() => props.options.find(({ value }) => value === chosen.value)?.label)
</script>

<template>
  <div
    class="press relative inline-flex h-12 shrink-0 items-center gap-2 rounded-lg bg-control px-3.5 text-base font-semibold whitespace-nowrap text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(color:--ring)"
  >
    <span aria-hidden="true" class="font-medium opacity-75">{{ label }}</span>
    <span aria-hidden="true">{{ shown }}</span>
    <Icon name="chevron-down" :size="18" class="ml-auto" />
    <select v-model="chosen" :aria-label="label" class="absolute inset-0 size-full cursor-pointer appearance-none bg-panel text-base opacity-0">
      <option v-for="{ value, label: name } in options" :key="String(value)" :value="value">{{ name }}</option>
    </select>
  </div>
</template>
