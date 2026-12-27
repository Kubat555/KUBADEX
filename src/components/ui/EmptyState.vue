<script setup>
// "Nothing here" / "could not load": a phrase, an optional hint and actions (e.g. reset filters, retry), and above them a
// `picture` if the page has one.
defineProps({
  title: { type: String, required: true },
  hint: { type: String, default: null },
})
</script>

<template>
  <div class="flex flex-col items-center gap-3 px-4 py-14 text-center">
    <slot name="picture" />
    <p class="font-display text-[2.125rem] text-balance">{{ title }}</p>
    <p v-if="hint" class="max-w-md text-base text-pretty text-soft">{{ hint }}</p>
    <div v-if="$slots.actions" class="mt-3 flex flex-wrap justify-center gap-2.5">
      <slot name="actions" />
    </div>
  </div>
</template>
