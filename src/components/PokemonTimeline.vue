<script setup>
// The Pokémon of the page through time: what changed in each generation, with a link to it in the game of that time.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { cartridge } from '../lib/cartridges'
import { dexLabel, flavorOf } from '../lib/gameDex'
import { pokemonPath } from '../lib/paths'
import { dexNo } from '../lib/utils'

const props = defineProps({
  stops: { type: Array, required: true }, // of timeline(), two at least
  name: { type: String, required: true },
  entry: { type: Object, required: true }, // v2 file of the Pokémon or form
  rows: { type: Array, required: true }, // of loadRows()
  abilityNames: { type: Object, required: true },
})

const { t, locale } = useI18n()

const GENERATIONS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']
const TIMES = { 0.25: '×¼', 0.5: '×½', 2: '×2', 4: '×4' }

// --- the sentences of timeline() ---
const list = computed(() => new Intl.ListFormat(locale.value))
const typeWords = (types) => list.value.format(types.map((type) => t(`types.${type}`)))
const abilityWords = (slugs) => list.value.format(slugs.map((slug) => props.abilityNames[slug]))
// how a param is written; the others are written as they are
const WORDS = {
  types: typeWords,
  typesBefore: typeWords,
  abilities: abilityWords,
  abilitiesBefore: abilityWords,
  forms: (labels) => list.value.format(labels),
  m: (multiplier) => TIMES[multiplier],
  game: (slug) => cartridge(slug).name,
}

function sentence({ key, params }) {
  const { changes, where, n = 1 } = params
  if (changes) {
    return changes.map(({ stat, now, before }) => t(key, { stat: t(`stats.${stat}`), now, before })).join('; ')
  }
  const words = Object.fromEntries(Object.entries(params).map(([name, value]) => [name, WORDS[name]?.(value) ?? value]))
  const text = t(key, words, n)
  return where ? t('pokemon.time.inGame', { what: text, game: cartridge(where).name }) : text
}

const items = computed(() => props.stops.map((stop) => {
  const { name, year } = cartridge(stop.game)
  const { from, text } = flavorOf(props.entry, stop.game, props.rows)
  return {
    ...stop,
    name,
    when: t('pokemon.time.where', { gen: GENERATIONS[stop.gen - 1], year }),
    number: stop.regional
      ? `${dexLabel(stop.game, stop.regional.dex, t)} ${dexNo(stop.regional.number)}`
      : t('pokemon.time.notInDex', { game: name }),
    sentences: stop.news.map(sentence),
    text,
    source: from === stop.game ? null : t('pokemon.flavorFrom', { game: cartridge(from).name }),
  }
}))
</script>

<template>
  <section class="animate-fadeup rounded-2xl border border-line bg-surface-1 p-5" style="animation-delay: 320ms">
    <h2 class="eyebrow">{{ t('pokemon.time.title', { name }) }}</h2>
    <ol class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <li
        v-for="stop in items" :key="stop.game"
        :data-game="stop.game"
        :aria-current="stop.isHere ? 'true' : null"
        class="flex min-w-0 flex-col rounded-xl border bg-panel p-4"
        :class="stop.isHere ? 'border-game' : 'border-line'"
      >
        <h3 class="flex items-center gap-2 font-display text-2xl text-ink">
          <span aria-hidden="true" class="size-2 shrink-0 bg-game"></span>{{ stop.name }}
        </h3>
        <p class="mt-1 text-sm text-ink">{{ stop.when }}</p>
        <p class="text-sm text-muted">{{ stop.number }}</p>
        <h4 class="eyebrow mt-3">{{ t('pokemon.time.changed') }}</h4>
        <ul class="mt-1 list-disc space-y-0.5 pl-4 text-sm text-ink">
          <li v-for="text in stop.sentences" :key="text">{{ text }}</li>
        </ul>
        <p class="mt-3 text-sm text-pretty text-muted">
          {{ stop.text }}
          <span v-if="stop.source" class="mt-1 block text-xs text-dim">{{ stop.source }}</span>
        </p>
        <p class="mt-auto pt-3 text-sm font-semibold">
          <span v-if="stop.isHere" class="text-ink">{{ t('pokemon.time.here') }}</span>
          <RouterLink
            v-else :to="pokemonPath(stop.game, stop.row)"
            class="inline-flex min-h-8 items-center text-ink underline decoration-line-strong underline-offset-2 transition-colors duration-(--dur-1) hover:decoration-dexglow"
          >{{ t('pokemon.time.open', { game: stop.name }) }}</RouterLink>
        </p>
      </li>
    </ol>
  </section>
</template>
