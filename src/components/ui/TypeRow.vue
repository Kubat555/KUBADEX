<script setup>
import { useI18n } from 'vue-i18n'

// The types as a filter: a small square of the colour and the name, a chosen one filled with it. How many may be chosen
// decides the page. A phone shows plates that wrap; wider screens a quiet row that wraps too, in columns where one
// last type would stand alone in its line, and is one line as soon as all types fit: the 15 of the first games are 1,065px
// wide, 18 are 1,255. In rem, because the letters grow with the font size of the browser; a page does not grow with it, so
// with a large one the line wraps again.
// The weight of the letters never changes, so a choice moves nothing.
defineProps({
  types: { type: Array, required: true },
  chosen: { type: Array, required: true },
  label: { type: String, required: true }, // for screen readers
})
defineEmits(['toggle'])

const { t } = useI18n()
</script>

<template>
  <fieldset class="min-w-0">
    <legend class="sr-only">{{ label }}</legend>
    <div
      class="flex flex-wrap gap-2 sm:-mx-1.5 sm:grid sm:grid-cols-6 sm:justify-items-start sm:gap-0 md:flex lg:grid lg:grid-cols-9"
      :class="types.length > 15
        ? 'min-[87.5rem]:flex min-[87.5rem]:justify-between'
        : 'xl:flex xl:justify-between'"
    >
      <button
        v-for="type in types"
        :key="type"
        type="button"
        :aria-pressed="chosen.includes(type)"
        class="press relative flex h-11 cursor-pointer items-center gap-1.75 rounded-lg px-3 text-[0.90625rem] font-semibold whitespace-nowrap text-white focus-visible:z-1 sm:px-1.5"
        :class="chosen.includes(type) ? 'bg-(--tile)' : 'max-sm:bg-control'"
        :style="{ '--tile': `var(--color-type-${type})` }"
        @click="$emit('toggle', type)"
      >
        <span aria-hidden="true" class="size-2.5 rounded-xs" :class="chosen.includes(type) ? 'bg-white' : 'bg-(--tile)'" />
        {{ t(`types.${type}`) }}
      </button>
    </div>
  </fieldset>
</template>
