<script setup>
import { useI18n } from 'vue-i18n'

// White on the colour of the type. On a band and on the colour of a type (`on-*` in main.css) it has a dark frame: a plate
// would be lost on its own colour.
defineProps({
  type: { type: String, required: true },
  size: { type: String, default: 'md' }, // sm | md
})

const { t } = useI18n()
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center rounded-md font-body leading-none font-semibold whitespace-nowrap text-white shadow-[0_0_0_3px_var(--badge-ring)]"
    :class="size === 'sm' ? 'px-2.75 py-1.75 text-sm' : 'px-4 py-2.5 text-base'"
    :style="{ background: `var(--color-type-${type})` }"
  >{{ t('types.' + type) }}</span>
</template>
