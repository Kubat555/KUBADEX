<script setup>
// The family of a Pokémon in a game: a column for each stage, and between two of them what has to be done.
import { computed, shallowReactive, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { artUrl, loadDex, loadItemNames, loadLocationNames, loadMoveNames } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { evolutionCells } from '../lib/evolution'
import { nameOf, sublineOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { wordEm } from '../lib/titleSize'
import { dexNo } from '../lib/utils'
import games from '../data/v2/games.json'
import Icon from './ui/Icon.vue'

const props = defineProps({
  node: { type: Object, required: true }, // of evolutionOf()
  game: { type: String, required: true }, // the links stay in this game
  species: { type: Number, required: true }, // of the page
})

const { t, locale } = useI18n()

const grid = computed(() => evolutionCells(props.node))
// More than two ways on from one Pokémon: its stages become a fan of tiles, each with what it takes inside.
const isFan = computed(() => grid.value.cols === 2 && grid.value.rows > 2)

const COLUMNS = 12 // of the fan
/** The place of a cell in numbers, for the styles below: they lay the same cells out in three ways. */
const cells = computed(() => {
  const { rows, cells: list } = grid.value
  const lines = Math.ceil(rows / 4)
  const perLine = Math.ceil(rows / lines)
  const inLastLine = rows - perLine * (lines - 1)
  return list.map((cell, i) => ({
    ...cell,
    place: {
      '--stage-at': cell.col * 2 - 1, // the line of the grid; the way to it stands on the line before
      '--way-at': cell.col * 2 - 2,
      '--leaf': cell.row,
      '--span': cell.span,
      // of a tile of the fan: the last line is filled too, whatever is left for it
      '--tile-span': COLUMNS / (i > perLine * (lines - 1) ? inLastLine : perLine),
      '--tile-span-phone': i === rows && rows % 2 ? 2 : 1,
      '--lines': lines,
    },
  }))
})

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
  <ul class="tree" :class="isFan ? 'fan' : 'line'" :style="{ '--ways': grid.cols - 1, '--leaves': grid.rows }">
    <li v-for="{ node: stage, col, span, how, place } in cells" :key="stage.row.slug" class="contents">
      <p v-if="how.length && !isFan" class="way" :style="place">
        <span><Icon name="arrow-right" :size="24" class="arrow" /> {{ sentence(how) }}</span>
      </p>
      <div class="stage" :class="{ first: col === 1, tall: span > 1 }" :style="place">
        <RouterLink
          :to="pokemonPath(game, stage.row)"
          :aria-current="stage.row.species === species ? 'page' : null"
          class="card press lift"
          :class="stage.row.species === species ? 'on-field' : 'on-panel'"
        >
          <p v-if="isFan && how.length" class="w-full text-[0.9375rem] wrap-anywhere leading-snug font-semibold text-balance">{{ sentence(how) }}</p>
          <img :src="artUrl(stage.row.slug)" alt="" width="130" height="130" loading="lazy" decoding="async" class="art" />
          <span class="text">
            <span class="title-fit block font-display" :style="{ '--em': wordEm(nameOf(stage.row)) }">{{ nameOf(stage.row) }}</span>
            <span v-if="sublineOf(stage.row)" class="mt-1.5 block text-[0.9375rem] leading-snug font-semibold text-balance">{{ sublineOf(stage.row) }}</span>
            <span class="mt-1.5 block text-[min(0.9375rem,22cqi)] leading-none" :class="stage.row.species === species ? '' : 'text-soft'">{{ numberOf(stage.row) }}</span>
          </span>
        </RouterLink>
      </div>
    </li>
  </ul>
</template>

<style scoped>
/* Without a branch, or with two: a stage is a column, a Pokémon that does not evolve any more is a row, and between two stages
   stands what it takes. On a phone the same grid is turned: the stages run down, two branches stand side by side. */
.line {
  display: grid;
  gap: 6px 10px;
  grid-template-columns: repeat(var(--leaves), minmax(0, 1fr));
}
.line > li > .stage {
  grid-column: var(--leaf) / span var(--span);
  grid-row: var(--stage-at);
}
.way {
  grid-column: var(--leaf) / span var(--span);
  grid-row: var(--way-at);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 4px 0;
  font-size: 0.9375rem;
  font-weight: 600;
  line-height: 1.3;
  text-align: center;
  text-wrap: balance;
  overflow-wrap: anywhere;
}
/* on a phone in the first line of the text, however many it has; else above them */
.arrow { margin: -6px 2px -2px 0; rotate: 90deg; vertical-align: middle; }

/* One Pokémon and three to eight ways on. */
.fan {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.fan .stage { grid-column: span var(--tile-span-phone); }
.fan .first { grid-column: 1 / -1; }
.fan .stage:not(.first) .card { justify-content: space-between; }

/* A card is as wide as its column: the art stands beside the name where there is room for both, else above it. */
.stage { display: grid; container: stage / inline-size; }
.card {
  --art: 6rem;
  --max: 1.875rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 14px 10px 16px;
  border-radius: 10px;
  text-align: center;
}
.art { width: var(--art); height: auto; flex: none; aspect-ratio: 1; object-fit: contain; } /* a share in --art is one of the width */
.text { width: 100%; min-width: 0; container-type: inline-size; }
@container stage (width >= 16.5rem) {
  .line .card, .first .card {
    --art: 5.5rem;
    --max: 2rem;
    flex-direction: row;
    justify-content: flex-start;
    gap: 18px;
    padding: 12px 16px;
    text-align: left;
  }
  .line .text, .first .text { flex: 1; }
}

@media (width >= 40rem) {
  @container stage (width >= 18rem) {
    .line .card, .first .card { --art: 6.875rem; --max: 2.5rem; padding: 18px 20px; }
  }
  @container stage (width >= 21.5rem) {
    .line .card, .first .card { --art: 8.125rem; padding: 18px 14px 18px 24px; } /* long names reach the edge */
  }
  @container stage (width >= 27rem) {
    .line .card, .first .card { --max: 3.5rem; }
  }

  .line {
    --way: calc(3rem + 6rem / var(--ways));
    gap: 14px 0;
    grid-template-columns: repeat(var(--ways), minmax(0, 1fr) var(--way)) minmax(0, 1fr);
  }
  .line > li > .stage {
    grid-column: var(--stage-at);
    grid-row: var(--leaf) / span var(--span);
  }
  .way {
    grid-column: var(--way-at);
    grid-row: var(--leaf) / span var(--span);
    padding: 0 6px;
  }
  .arrow { display: block; margin: 0 auto 6px; rotate: none; }
  .fan { gap: 14px; grid-template-columns: repeat(12, minmax(0, 1fr)); }
  .fan .stage { grid-column: span var(--tile-span); }
  .fan .first { grid-column: 1 / -1; }
  /* over the rows of its branches a card is high: the art gets the room */
  .line .tall .card {
    --art: min(100%, 12.5rem);
    flex-direction: column;
    justify-content: center;
    padding-inline: 16px;
    text-align: center;
  }
  .line .tall .text { flex: none; }
}
@media (width >= 64rem) {
  .fan { grid-template-columns: minmax(0, 3fr) repeat(12, minmax(0, 0.65fr)); }
  .fan .first { grid-column: 1; grid-row: 1 / span var(--lines); }
  .fan .first .card {
    --art: min(100%, 15rem);
    flex-direction: column;
    justify-content: center;
    padding-inline: 16px;
    text-align: center;
  }
  .fan .first .text { flex: none; }
  .fan .card { --art: 6.875rem; }
}
@media (width >= 80rem) {
  .line { --way: calc(6rem + 4rem / var(--ways)); }
  .way { padding: 0 10px; }
}
</style>
