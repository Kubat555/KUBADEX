<script setup>
// The family of a Pokémon in a game: a column for each stage, and between two of them what has to be done.
import { computed, shallowReactive, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { artUrl, loadDex, loadItemNames, loadLocationNames, loadMoveNames } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { evolutionCells } from '../lib/evolution'
import { nameOf, sublineOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { dexNo } from '../lib/utils'
import games from '../data/v2/games.json'

const props = defineProps({
  node: { type: Object, required: true }, // of evolutionOf()
  game: { type: String, required: true }, // the links stay in this game
  species: { type: Number, required: true }, // of the page
})

const { t, locale } = useI18n()

const grid = computed(() => evolutionCells(props.node))

// --- the ways of evolutionOf() in words ---
// The files with the names are asked for only when a way needs them. Until one is here, or if it does not load, the slug
// stands in: "thunder-stone" is "Thunder Stone" in both.
const LOADERS = { item: loadItemNames, place: loadLocationNames, move: loadMoveNames }
const names = shallowReactive({})
watch(grid, ({ cells }) => {
  const params = cells.flatMap(({ how }) => how.flatMap((way) => [way, ...way.more])).map((part) => Object.keys(part.params))
  for (const kind of new Set(params.flat())) {
    if (LOADERS[kind] && !names[kind]) LOADERS[kind]().then((list) => { names[kind] = list }, () => {})
  }
}, { immediate: true })

const spelled = (slug) => slug.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ')
const number = computed(() => new Intl.NumberFormat(locale.value))
// how a param is written
const WORDS = {
  item: (slug) => names.item?.[slug] ?? spelled(slug),
  place: (slug) => names.place?.[slug] ?? spelled(slug),
  move: (slug) => names.move?.[slug] ?? spelled(slug),
  type: (slug) => t(`types.${slug}`),
  region: (slug) => games.regions.find((region) => region.slug === slug).en,
  name: (name) => name,
  n: (n) => number.value.format(n),
}
const wordsOf = (params) => Object.fromEntries(Object.entries(params).map(([kind, value]) => [kind, WORDS[kind](value)]))

const either = computed(() => new Intl.ListFormat(locale.value, { type: 'disjunction' }))
/** "Level up, high Friendship (daytime)", "Cracked Pot or Chipped Pot": every condition takes the sentence so far as `{how}`. */
const sentence = (how) => either.value.format(how.map(({ key, params, more }) => (
  more.reduce((text, part) => t(part.key, { how: text, ...wordsOf(part.params) }), t(key, wordsOf(params)))
)))

// --- numbers ---
// As on the page of each Pokémon: that of the first dex of the game with the species, else the National one. The page has
// loaded these files before.
const dexes = shallowRef([])
watch(() => props.game, async (game) => {
  dexes.value = []
  if (game === 'national') return
  const files = await Promise.all(cartridge(game).dexes.map(loadDex)).catch(() => [])
  if (game === props.game) dexes.value = files
}, { immediate: true })
function numberOf({ species }) {
  const entry = dexes.value.map((file) => file.find(([id]) => id === species)).find(Boolean)
  return dexNo(entry ? entry[1] : species)
}
</script>

<template>
  <!-- the padding is the place of a lifted card and its glow -->
  <div class="scrollbar-thin -mx-3.5 -mb-3.5 overflow-x-auto p-3.5">
    <ul class="grid w-max items-center gap-x-1 gap-y-3" :style="{ gridTemplateColumns: `repeat(${grid.cols * 2 - 1}, 7rem)` }">
      <li v-for="{ node: stage, col, row, span, how } in grid.cells" :key="stage.row.slug" class="contents">
        <p
          v-if="how.length"
          class="flex flex-col items-center px-1 text-center text-xs leading-snug text-balance text-muted"
          :style="{ gridColumn: col * 2 - 2, gridRow: `${row} / span ${span}` }"
        >
          {{ sentence(how) }}
          <svg viewBox="0 0 40 10" class="mt-0.5 w-10 text-dim" aria-hidden="true">
            <path d="M0 5h32m0 0-6-4m6 4-6 4" stroke="currentColor" stroke-width="1.5" fill="none" />
          </svg>
        </p>
        <RouterLink
          :to="pokemonPath(game, stage.row)"
          :aria-current="stage.row.species === species ? 'page' : null"
          class="flex flex-col items-center gap-1 rounded-xl border p-2.5 transition-[translate,border-color] duration-(--dur-1) hover:-translate-y-0.5"
          :class="stage.row.species === species ? 'border-dex bg-dex/10 shadow-[0_0_14px_rgba(227,53,13,0.25)]' : 'border-line bg-panel hover:border-line2'"
          :style="{ gridColumn: col * 2 - 1, gridRow: `${row} / span ${span}` }"
        >
          <img :src="artUrl(stage.row.slug)" alt="" width="64" height="64" loading="lazy" decoding="async" class="size-16 object-contain" />
          <span class="num text-[11px] text-dim">{{ numberOf(stage.row) }}</span>
          <span class="w-full text-center text-xs leading-snug font-semibold text-balance break-words text-ink">{{ nameOf(stage.row) }}</span>
          <span v-if="sublineOf(stage.row)" class="w-full text-center text-[11px] leading-snug text-balance text-muted">{{ sublineOf(stage.row) }}</span>
        </RouterLink>
      </li>
    </ul>
  </div>
</template>
