<script setup>
// A white text field with a magnifying glass. `class` and `style` go to its box, every other attribute and listener to the
// <input>, so a field with a list under it can be a combobox: role, aria-*, @keydown.
import { ref } from 'vue'
import Icon from './Icon.vue'

defineOptions({ inheritAttrs: false })

defineProps({
  label: { type: String, required: true }, // for screen readers
  placeholder: { type: String, default: null },
})
const text = defineModel({ type: String, default: '' })

const input = ref(null)
defineExpose({ focus: (options) => input.value?.focus(options) })
</script>

<template>
  <div class="relative flex min-w-0 items-center" :class="$attrs.class" :style="$attrs.style">
    <Icon name="search" :size="19" class="pointer-events-none absolute left-3.5 text-on-light" />
    <!-- scheme-light: the cross that the browser puts into a search field would be white on white -->
    <input
      ref="input"
      v-model="text"
      type="search"
      :aria-label="label"
      :placeholder="placeholder"
      v-bind="{ ...$attrs, class: null, style: null }"
      class="h-12 w-full min-w-0 rounded-lg bg-white pr-3.5 pl-10.5 text-base text-on-light scheme-light placeholder:text-on-light/65"
    />
  </div>
</template>
