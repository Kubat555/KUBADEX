<script setup>
// The forms of a Pokémon in a game, two at least: up to three as wide cards (tiles between a phone and 1280px, where a third
// card would be left alone), more of them as tiles. The last line is stretched, so it has no gap.
import { computed, reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { artUrl } from '../lib/api'
import { nameOf, sublineOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { wordEm } from '../lib/titleSize'
import TypeBadge from './TypeBadge.vue'

const props = defineProps({
  forms: { type: Array, required: true }, // rows of eraRows()
  current: { type: Object, required: true }, // that of the page
  game: { type: String, required: true },
})

const { t } = useI18n()

const isFew = computed(() => props.forms.length <= 3)
/** In lines of at most `max`, all as full as they can be: 8 are 4 + 4, 17 are 6 + 6 + 5. */
function perLine(max) {
  const n = props.forms.length
  return Math.ceil(n / Math.ceil(n / max))
}
const layout = computed(() => ({
  '--phone': isFew.value ? 1 : 2,
  '--tablet': perLine(4),
  '--desktop': perLine(7),
  // two cards share the whole page, so they are larger
  '--art': props.forms.length === 2 ? '200px' : '150px',
  '--name': props.forms.length === 2 ? '2.75rem' : '2.25rem',
}))

const cards = computed(() => props.forms.map((row) => {
  const name = (sublineOf(row) ?? nameOf(row)).replace(/ ([XYZ])$/, '\u00a0$1') // the letter of a Mega never stands alone
  return { row, name, em: wordEm(name) }
}))
const broken = reactive(new Set()) // slugs whose artwork did not load: the place stays, empty
</script>

<template>
  <ul class="flex flex-wrap gap-(--gap) [--gap:0.625rem] sm:[--gap:0.875rem]" :style="layout">
    <!-- 1px less than the share: rounding must not push the last one of a line into the next -->
    <li
      v-for="{ row, name, em } in cards" :key="row.id"
      class="@container flex min-w-0 grow basis-[calc((100%+var(--gap))/var(--phone)-var(--gap)-1px)]
        sm:basis-[calc((100%+var(--gap))/var(--tablet)-var(--gap)-1px)] xl:basis-[calc((100%+var(--gap))/var(--desktop)-var(--gap)-1px)]"
    >
      <RouterLink
        :to="pokemonPath(game, row)"
        :aria-current="row === current ? 'page' : null"
        class="press w-full rounded-[10px] p-3"
        :class="[
          row === current ? 'on-field' : 'on-panel',
          isFew
            ? 'few'
            : 'flex flex-col gap-2.5',
        ]"
      >
        <!-- The files are squares and most drawings are wide: on a card the picture is higher than its place, into the padding. -->
        <span class="flex items-center justify-center" :class="isFew ? 'h-[min(150px,38cqi)] sm:h-[min(150px,70cqi)] xl:h-[min(var(--art),38cqi)]' : 'h-[min(150px,70cqi)]'">
          <img
            :src="artUrl(row.slug)" alt="" width="200" height="200" loading="lazy" decoding="async"
            class="aspect-square w-auto max-w-none" :class="[isFew ? 'h-[120%] sm:max-xl:h-full' : 'h-full', { invisible: broken.has(row.slug) }]"
            @error="broken.add(row.slug)"
          />
        </span>
        <span class="flex min-w-0 flex-col items-start" :class="isFew ? 'gap-2.25' : 'gap-1.5'">
          <span
            class="font-display"
            :class="isFew
              ? 'few-name'
              : 'text-[min(1.625rem,(100cqi-1.5rem)/var(--em))]'"
            :style="{ '--em': em }"
          >{{ name }}</span>
          <span v-if="isFew" class="flex flex-wrap gap-1.25">
            <TypeBadge v-for="type in row.types" :key="type" :type="type" size="sm" />
          </span>
          <span v-else class="text-sm leading-tight font-semibold">{{ row.types.map((type) => t(`types.${type}`)).join(', ') }}</span>
          <span class="text-[0.9375rem] leading-tight" :class="{ 'text-soft': row !== current }">{{ t('pokemon.total', { n: row.bst }) }}</span>
        </span>
      </RouterLink>
    </li>
  </ul>
</template>

<style scoped>
/* one or two forms: the picture beside the text, on a tablet above it */
.few {
  display: grid; grid-template-columns: 42cqi minmax(0, 1fr); align-items: center; gap: 0.875rem;
  @media (40rem <= width < 80rem) { display: flex; flex-direction: column; align-items: stretch; gap: 0.625rem; }
  @media (width >= 80rem) { padding: 1.125rem; }
}
.few-name {
  font-size: min(1.875rem, (58cqi - 2.5rem) / var(--em));
  @media (40rem <= width < 80rem) { font-size: min(1.875rem, (100cqi - 1.5rem) / var(--em)); }
  @media (width >= 80rem) { font-size: min(var(--name), (58cqi - 3.25rem) / var(--em)); }
}
</style>
