<script setup>
// A line of the panel "Base stats": name, value, bar. It is an <li>.
import { ref, computed, onMounted } from 'vue'
import { statColor } from '../lib/utils'

const props = defineProps({
  label: { type: String, required: true },
  value: { type: Number, required: true },
  max: { type: Number, default: 160 }, // the few higher values fill the bar too
})

// The bar grows from zero once mounted, then follows the value: the page keeps its sections
// when it flips to the next entry, so the bar moves from the old stat to the new one.
const grown = ref(false)
onMounted(() => requestAnimationFrame(() => (grown.value = true)))
const width = computed(() => (grown.value ? Math.min(100, (props.value / props.max) * 100) : 0))
</script>

<template>
  <li class="grid grid-cols-[4.375rem_2.5rem_minmax(0,1fr)] items-center gap-2.5">
    <span class="text-[0.9375rem] leading-none text-soft">{{ label }}</span>
    <span class="font-display text-[1.875rem] leading-none">{{ value }}</span>
    <span aria-hidden="true" class="h-3.5 overflow-hidden rounded-[3px] bg-line">
      <span
        class="block h-full rounded-[3px] transition-[width] duration-700 ease-out"
        :style="{ width: `${width}%`, background: statColor(value) }"
      ></span>
    </span>
  </li>
</template>
