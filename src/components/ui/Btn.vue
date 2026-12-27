<script setup>
// A button, or a link that looks like one (`to`). `primary` is the one main action of a page or a window.
import { RouterLink } from 'vue-router'

defineProps({
  to: { type: [String, Object], default: null },
  primary: { type: Boolean, default: false },
})

const LOOK = 'press inline-flex h-13 shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded-lg px-4.5 text-[1.0625rem] leading-none font-bold whitespace-nowrap sm:px-6'
</script>

<template>
  <RouterLink v-if="to" :to="to" :class="[LOOK, primary ? 'bg-accent text-on-light' : 'bg-control text-white']"><slot /></RouterLink>
  <button v-else type="button" :class="[LOOK, primary ? 'bg-accent text-on-light' : 'bg-control text-white']"><slot /></button>
</template>
