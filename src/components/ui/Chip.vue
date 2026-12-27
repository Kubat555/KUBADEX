<script setup>
// A switch: on or off. On: white with a check mark.
import Icon from './Icon.vue'

defineProps({
  pressed: { type: Boolean, default: false },
})
</script>

<template>
  <button
    type="button"
    :aria-pressed="pressed"
    class="press inline-flex h-12 shrink-0 cursor-pointer items-center gap-2 rounded-lg px-4 text-base leading-none font-bold whitespace-nowrap"
    :class="pressed ? 'bg-white text-on-light' : 'bg-control text-white'"
  >
    <Icon v-if="pressed" name="check" :size="18" />
    <slot />
  </button>
</template>
