<script setup>
// The part of a Pokémon page that only the five Gen 3 games have so far: where to find it, moves, training and catching.
// Several roots: they are sections of the page, which spaces them and has the colours of the game.
import { ref, shallowRef, computed, nextTick, watch, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'
import { loadPokemon, loadRows } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { placesOf } from '../lib/encounters'
import { hasChance, wayAt } from '../lib/encounterWays'
import { eraRows } from '../lib/gameDex'
import { pokemonPath, speciesPath } from '../lib/paths'
import { ancestorIds, isObtainable, obtainHints } from '../lib/obtain'
import { lineEm, wordEm } from '../lib/titleSize'
import { GAMES, GAME_ORDER } from '../data/games'
import { specialFor } from '../data/specialEncounters'
import kantoMap from '../data/maps/kanto.json'
import hoennMap from '../data/maps/hoenn.json'
import GameCover from './GameCover.vue'
import GameCovers from './GameCovers.vue'
import RegionMap from './RegionMap.vue'
import MovesTable from './MovesTable.vue'
import CatchCalculator from './CatchCalculator.vue'
import GameSprite from './ui/GameSprite.vue'
import Icon from './ui/Icon.vue'

const props = defineProps({
  entry: { type: Object, required: true }, // v1 file of the species
  movedex: { type: Object, required: true }, // loadMoves() of the game
  locations: { type: Object, required: true }, // loadLocations() of the game
  game: { type: String, required: true },
})

const { t, locale } = useI18n()

const num = computed(() => new Intl.NumberFormat(locale.value))
const percent = computed(() => new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 1 }))

const version = computed(() => GAMES[props.game])

// Pokémon as this game has them, for the coloured tiles; the page has loaded the rows before
const rows = shallowRef([])
loadRows().then((all) => { rows.value = all }, () => {})
const rowsHere = computed(() => (rows.value.length ? eraRows(rows.value, props.game) : []))
const rowOf = (species) => {
  const forms = rowsHere.value.filter((row) => row.species === species)
  return forms.find(({ isDefault }) => isDefault) ?? forms[0] // Deoxys has one form in each game, not the default one everywhere
}
const ownRow = computed(() => rowOf(props.entry.id))
const tileColor = (row) => ({ '--tile': row ? `var(--color-type-${row.types[0]})` : 'var(--panel)' })

// --- encounters ---
const specialNotes = computed(() => specialFor(props.entry.id, props.game))
const region = computed(() => version.value.region)
const mapData = computed(() => (region.value === 'kanto' ? kantoMap : hoennMap))

const encList = computed(() => {
  const { places } = mapData.value
  return placesOf(props.locations, props.entry.id, places).map((found) => {
    const place = places.find(({ slug }) => slug === found.slug) ?? found
    const methods = found.methods.map((way) => {
      const { icon, key } = wayAt(way.method, place)
      return { ...way, icon, label: t(key) }
    })
    return { ...found, methods }
  })
})

const levelsOf = ({ min, max }) => t('pokemon.where.level', { lv: min === max ? min : `${min}–${max}` })
const isTrade = (method) => method === 'npc-trade' // neither its levels nor its chance would tell anything
const fmtChance = (chance) => percent.value.format(chance / 100)
const bestArea = ({ area }) => area || t('pokemon.where.mainArea')

/** The lines of a place in the map. Its levels are those of all areas, so the chance of the best one is a line of its own. */
function linesOf(way) {
  if (isTrade(way.method)) return [way.label]
  const line = `${way.label}, ${levelsOf(way)}`
  if (!hasChance(way.method)) return [line]
  if (way.many) return [line, t('map.upToArea', { chance: way.chance, area: bestArea(way) })]
  return [`${line}, ${fmtChance(way.chance)}`]
}
const highlights = computed(() => Object.fromEntries(
  encList.value.filter((e) => e.onMap).map((e) => [e.slug, { lines: e.methods.flatMap(linesOf) }]),
))
const hasMap = computed(() => encList.value.some((e) => e.onMap)) // the roaming ones and two islands of events are on no map
const placeCount = computed(() => t('pokemon.where.places', { n: encList.value.length, game: version.value.label }, encList.value.length))
const offMapEncounters = computed(() => encList.value.filter((e) => !e.onMap))

// Few places get larger cards.
const listSize = computed(() => {
  const ways = encList.value.reduce((sum, { methods }) => sum + methods.length, 0)
  const cards = encList.value.length + specialNotes.value.length
  return {
    isSparse: encList.value.length <= 2 && ways <= 3,
    perLine: Math.ceil(cards / Math.ceil(cards / 3)), // below the map: three at most, and no card alone in its line if it can be
  }
})

// The map gives its height to the column beside it. What the cards leave of it is for a tile of the Pokémon, whose sprite is as
// large as there is room for. How many lines a note or a chance takes depends on the width of the column, so it is measured.
const columnEl = ref(null)
const listEl = ref(null)
const spriteBox = ref(null) // null: no room for a tile, the cards share the whole height
const listScrolls = ref(false)
const isListCut = ref(false) // there is more below the lower edge
const TILE_REST = 5.375 // rem: the title of the tile, the space around it and the gap to the list

/** The height that a card needs. A list without a tile stretches it, so what counts is what is in it. */
function heightOf(card) {
  const { paddingTop, paddingBottom } = getComputedStyle(card)
  const { top } = card.firstElementChild.getBoundingClientRect()
  return card.lastElementChild.getBoundingClientRect().bottom - top + parseFloat(paddingTop) + parseFloat(paddingBottom)
}
function fitTile() {
  const cards = [...listEl.value.children]
  const list = cards.reduce((sum, card) => sum + heightOf(card), parseFloat(getComputedStyle(listEl.value).rowGap) * (cards.length - 1))
  const rest = TILE_REST * parseFloat(getComputedStyle(document.documentElement).fontSize)
  const { clientWidth, clientHeight } = columnEl.value
  spriteBox.value = [256, 192, 128].find((box) => box <= clientWidth && box + rest <= clientHeight - list) ?? null
  nextTick(readScroll)
}
function readScroll() {
  if (!listEl.value) return
  const { scrollHeight, scrollTop, clientHeight } = listEl.value
  listScrolls.value = scrollHeight > clientHeight + 1
  isListCut.value = scrollHeight - scrollTop - clientHeight > 1
}
// Neither the column nor what is in the cards changes with the tile, so the answer cannot ask the question again.
const observer = new ResizeObserver(() => { if (columnEl.value) fitTile() })
watch([columnEl, encList, specialNotes], () => {
  observer.disconnect()
  if (!columnEl.value) return
  for (const el of [columnEl.value, ...listEl.value.querySelectorAll('.place > *')]) observer.observe(el)
  fitTile()
}, { flush: 'post' })
onBeforeUnmount(() => observer.disconnect())

// --- how to get it when it is not wild in this game ---
const isWild = computed(() => encList.value.length > 0)
// Pre-evolutions (nearest first) are fetched only when the entry has no encounter and no note of its own in one of the games:
// in this one the hint needs them, in another one its cover.
const ancestors = ref(null) // { id, list }: `id` is the entry they belong to, `list` is null if they did not load
const needsAncestors = computed(() => !isWild.value && !specialNotes.value.length)
const coversNeedAncestors = computed(() => {
  const { encounters, id } = props.entry
  return GAME_ORDER.some((v) => !encounters[v]?.length && !specialFor(id, v).length)
})
watch([() => props.entry, () => needsAncestors.value || coversNeedAncestors.value], async ([entry, need]) => {
  if (!need || (ancestors.value?.id === entry.id && ancestors.value.list)) return
  try {
    const list = await Promise.all(ancestorIds(entry.evolution, entry.id).map(loadPokemon))
    if (props.entry.id === entry.id) ancestors.value = { id: entry.id, list }
  } catch {
    // no hint for this entry then; "not found in the wild" still shows, and the page itself is fine
    if (props.entry.id === entry.id) ancestors.value = { id: entry.id, list: null }
  }
}, { immediate: true })

// null while the pre-evolutions load
const hint = computed(() => {
  const isLoaded = ancestors.value?.id === props.entry.id
  if (needsAncestors.value && !isLoaded) return null
  const list = needsAncestors.value ? ancestors.value.list : []
  if (!list) return { kind: 'unknown' }
  return obtainHints({ p: props.entry, version: props.game, ancestors: list, specialFor })[0]
})

// The covers of the games where it cannot be had without a trade are dimmed, by the rule of the team page. null, no cover is
// dimmed: the pre-evolutions are not here yet or did not load.
const obtainableIn = computed(() => {
  const list = ancestors.value?.id === props.entry.id ? ancestors.value.list : null
  if (coversNeedAncestors.value && !list) return null
  return GAME_ORDER.filter((v) => isObtainable({ p: props.entry, version: v, ancestors: list ?? [], specialFor }))
})

// v1 writes the names of two items by their slugs
const ITEMS = { 'Kings Rock': 'King’s Rock', 'Up Grade': 'Upgrade' }
/** What it takes from the ancestor to the Pokémon of the page: "Leaf Stone", "Level 16, then Trade". */
const stepsFrom = (id) => {
  const path = (node, steps) => {
    if (node.id === props.entry.id) return steps
    for (const next of node.evolvesTo) {
      const found = path(next, node.id === id || steps.length ? [...steps, next.condition] : steps)
      if (found) return found
    }
    return null
  }
  return path(props.entry.evolution, [])
    .map((step) => Object.entries(ITEMS).reduce((text, [slug, name]) => text.replace(slug, name), step))
    .reduce((first, next) => t('pokemon.where.then', { first, next }))
}

/** The tile beside it: the ancestor to begin with, else the Pokémon of the page; null while nothing is known yet. */
const notWildTile = computed(() => {
  if (!hint.value) return null
  const { kind, fromId } = hint.value
  if (kind !== 'evolve') return { row: ownRow.value, text: props.entry.genus }
  const row = rowOf(fromId)
  return { row, text: stepsFrom(fromId), to: row && pokemonPath(props.game, row) }
})

// --- training ---
const evYield = computed(() => (
  Object.entries(props.entry.training.evYield).map(([stat, n]) => `${n} ${t(`stats.${stat}`)}`).join(', ') || '–'
))
// v1 has the words of the source, "Humanshape" or "No Eggs"
const eggGroup = (word) => t(`pokemon.training.eggGroup.${word.toLowerCase().replace(' ', '-')}`)
const facts = computed(() => {
  const { training, baseExp } = props.entry
  return [
    { label: 'catchRate', value: num.value.format(training.catchRate), of: '/ 255' },
    { label: 'baseExp', value: baseExp ?? '–' },
    { label: 'evYield', value: evYield.value },
    { label: 'happiness', value: training.baseHappiness },
    { label: 'growth', value: training.growthRate },
    { label: 'eggGroups', value: training.eggGroups.map(eggGroup).join(', ') || '–' },
    { label: 'hatchSteps', value: `~${num.value.format(training.hatchSteps)}` },
  ].map((fact) => ({ ...fact, value: String(fact.value) }))
})
// null = genderless
const genders = computed(() => {
  const { genderFemale: share } = props.entry.training
  if (share === null) return null
  return [{ label: 'male', share: 100 - share }, { label: 'female', share }]
})
const gendersEm = computed(() => genders.value.reduce((sum, { share }) => sum + lineEm(percent.value.format(share / 100)), 0.4))
/** A value may take two lines, but no word may stick out. */
const twoLinesEm = (text) => Math.max(wordEm(text), lineEm(text) / 1.7)

const TITLE = 'font-display text-[min(2.875rem,15vw)] lg:text-[4rem]' // the vw are for a large font on a phone
const SECTION = 'flex flex-col gap-4 lg:gap-5.5'
</script>

<template>
  <!-- WHERE TO FIND -->
  <section :class="SECTION">
    <div class="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <h2 :class="TITLE">{{ t('pokemon.sections.where') }}</h2>
      <GameCovers :game="game" :active="obtainableIn" />
    </div>

    <!-- nothing of its own here: how to get it instead (a note, evolve, trade, or nothing known) -->
    <div
      v-if="!isWild"
      class="not-wild" :class="{ 'many-games': hint?.versions?.length > 2 }"
    >
      <div class="flex min-h-30 flex-col justify-center gap-2.5 rounded-[10px] on-panel px-4 py-5 lg:min-h-38 lg:px-6.5">
        <p class="font-display text-[2.125rem] lg:text-[2.5rem]">{{ t('pokemon.where.title') }}</p>
        <p class="text-[1.0625rem] leading-normal text-pretty">
          <template v-if="hint?.kind === 'evolve'">{{ t('pokemon.where.evolve', { name: hint.fromLabel, game: version.label }) }}</template>
          <template v-else-if="hint?.kind === 'trade'">{{ t('pokemon.where.trade') }}</template>
          <template v-else-if="hint?.kind === 'none'">{{ t('pokemon.where.none') }}</template>
          <template v-else>{{ t('pokemon.where.notWild', { game: version.label }) }}</template>
        </p>
        <p v-for="{ note } in specialNotes" :key="note" class="text-[1.0625rem] leading-normal text-pretty">{{ note }}</p>
      </div>

      <ul v-if="hint?.kind === 'trade'" class="games grid gap-2.5 lg:gap-3.5" :style="{ '--n': hint.versions.length }">
        <li v-for="v in hint.versions" :key="v" class="@container/tile grid">
          <RouterLink
            :to="speciesPath(v, entry.name)" replace :data-game="v"
            class="press lift flex items-center gap-4 rounded-[10px] on-field p-3 @max-[12rem]/tile:flex-col @max-[12rem]/tile:justify-center @max-[12rem]/tile:gap-2.5 @min-[18rem]/tile:gap-5"
          >
            <span class="block w-14 shrink-0 @max-[12rem]/tile:w-20 @min-[14rem]/tile:sm:w-24 @min-[18rem]/tile:lg:w-32"><GameCover :game="v" /></span>
            <span class="@container block w-full min-w-0 flex-1 @max-[12rem]/tile:flex-none @max-[12rem]/tile:text-center">
              <span class="title-fit block font-display whitespace-nowrap [--max:2rem] lg:[--max:2.5rem]" :style="{ '--em': lineEm(cartridge(v).name) }">{{ cartridge(v).name }}</span>
            </span>
          </RouterLink>
        </li>
      </ul>

      <component
        :is="notWildTile.to ? RouterLink : 'div'" v-else-if="notWildTile"
        :to="notWildTile.to" class="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[10px] on-tile px-4 py-3 lg:px-6.5"
        :class="notWildTile.to ? 'press lift' : ''" :style="tileColor(notWildTile.row)"
      >
        <GameSprite v-if="notWildTile.row" :set="cartridge(game).spriteSet" :slug="notWildTile.row.slug" :box="128" />
        <span class="@container block min-w-0 flex-[1_1_6.5rem]">
          <span class="title-fit block font-display [--max:2.5rem] lg:[--max:3rem]" :style="{ '--em': wordEm(notWildTile.row?.name ?? '') }">{{ notWildTile.row?.name }}</span>
          <span class="mt-2 block text-[1.0625rem] leading-snug font-semibold text-balance">{{ notWildTile.text }}</span>
        </span>
      </component>
      <div v-else class="min-h-38 rounded-[10px] on-panel"></div>
    </div>

    <template v-else>
      <div class="grid gap-5 xl:gap-3.5" :class="hasMap && (region === 'kanto' ? 'xl:grid-cols-[min(764px,66.5%)_minmax(0,1fr)]' : 'xl:grid-cols-[min(856px,74.5%)_minmax(0,1fr)]')">
        <div v-if="hasMap" class="min-w-0"><RegionMap :map="mapData" :highlights="highlights" :interactive="false" /></div>

        <!-- beside the map it is as high as the map, whatever is in it -->
        <div class="relative min-w-0">
          <div ref="columnEl" class="flex flex-col gap-2.5 lg:gap-3.5" :class="[hasMap ? 'xl:absolute xl:inset-0' : 'lg:flex-row lg:*:flex-1', { cut: isListCut }]">
            <div
              v-if="!hasMap || spriteBox"
              class="flex items-center gap-x-5 rounded-[10px] on-tile px-4 py-3 lg:px-6.5"
              :class="hasMap ? 'max-xl:hidden min-h-0 flex-1 flex-col justify-center gap-y-3.5 overflow-hidden text-center' : 'flex-wrap gap-y-2'"
              :style="tileColor(ownRow)"
            >
              <GameSprite v-if="ownRow" :set="cartridge(game).spriteSet" :slug="ownRow.slug" :box="hasMap ? spriteBox : 128" />
              <p class="@container" :class="hasMap ? 'w-full' : 'min-w-0 flex-[1_1_6.5rem]'">
                <span class="title-fit block font-display text-balance [--max:2.125rem]" :class="hasMap ? '' : 'lg:[--max:2.5rem]'" :style="{ '--em': hasMap ? lineEm(placeCount) : wordEm(placeCount) }">{{ placeCount }}</span>
              </p>
            </div>

            <!-- without the tile above it the list says how much there is; below the map only one that may scroll -->
            <p v-if="hasMap && !spriteBox" class="text-base leading-tight font-semibold" :class="encList.length > 2 ? '' : 'max-xl:hidden'">{{ placeCount }}</p>
            <!-- nothing in it takes the focus: a long one is a stop of its own, so that the arrow keys can scroll it -->
            <ul
              ref="listEl" class="places scrollbar-thin" :class="[hasMap ? 'beside-map' : '', { sparse: listSize.isSparse, grows: !spriteBox }]"
              :style="{ '--per-line': listSize.perLine }" :tabindex="listScrolls ? 0 : null" :aria-label="placeCount" @scroll.passive="readScroll"
            >
              <li v-for="s in specialNotes" :key="s.note" class="place">
                <p class="name font-display">{{ t('pokemon.where.special') }}</p>
                <p class="mt-1.5 text-base leading-normal text-pretty">{{ s.note }}</p>
              </li>
              <li v-for="e in encList" :key="e.slug" class="place">
                <p class="name font-display">
                  {{ e.label }}
                  <span v-if="e.region !== region" class="font-body text-sm font-semibold text-soft normal-case">{{ t(`pokemon.region.${e.region}`) }}</span>
                </p>
                <ul class="ways">
                  <li v-for="m in e.methods" :key="m.method" class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span class="flex min-w-0 flex-[1_1_8rem] items-center gap-2 leading-snug">
                      <Icon :name="m.icon" :size="18" />
                      <span class="min-w-0">
                        {{ m.label }}<template v-if="!isTrade(m.method)">, <span class="whitespace-nowrap">{{ levelsOf(m) }}</span></template>
                      </span>
                    </span>
                    <template v-if="hasChance(m.method)">
                      <span class="ml-auto flex items-baseline gap-1.5 whitespace-nowrap">
                        <span v-if="m.many" class="text-sm text-soft">{{ t('pokemon.where.upTo') }}</span>
                        <span class="chance font-display">{{ fmtChance(m.chance) }}</span>
                      </span>
                      <span aria-hidden="true" class="bar"><span :style="{ width: `${m.chance}%` }"></span></span>
                      <span v-if="m.many" class="basis-full text-sm text-soft">{{ t('pokemon.where.best', { area: bestArea(m) }) }}</span>
                    </template>
                  </li>
                </ul>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <p v-if="offMapEncounters.length" class="text-sm text-soft">
        {{ t(hasMap ? 'pokemon.where.offMap' : 'pokemon.where.offMapOnly', { map: t(`pokemon.region.${region}`) }) }}
      </p>
    </template>
  </section>

  <!-- MOVES -->
  <section :class="SECTION">
    <MovesTable :moves="entry.moves" :movedex="movedex" :version-group="version.vg">
      <h2 :class="TITLE">{{ t('pokemon.sections.moves') }}</h2>
    </MovesTable>
  </section>

  <!-- TRAINING AND BREEDING -->
  <section :class="SECTION">
    <h2 :class="TITLE">{{ t('pokemon.sections.training') }}</h2>
    <dl class="grid grid-cols-2 gap-2.5 md:auto-rows-fr md:grid-cols-4 lg:gap-3.5">
      <!-- the value above its name, and still the name first for a reader -->
      <div v-for="fact in facts" :key="fact.label" class="@container fact">
        <dt>{{ t(`pokemon.training.${fact.label}`) }}</dt>
        <dd class="title-fit font-display" :style="{ '--em': twoLinesEm(fact.value) }">
          {{ fact.value }} <span v-if="fact.of" class="text-[0.5em] text-soft">{{ fact.of }}</span>
        </dd>
      </div>
      <div v-if="!genders" class="@container fact">
        <dt>{{ t('pokemon.training.gender') }}</dt>
        <dd class="title-fit font-display" :style="{ '--em': twoLinesEm(t('pokemon.training.genderless')) }">{{ t('pokemon.training.genderless') }}</dd>
      </div>
      <div v-else class="@container fact">
        <dt class="sr-only">{{ t('pokemon.training.gender') }}</dt>
        <dd class="genders font-display">
          <span v-for="g in genders" :key="g.label" class="contents">
            <span class="fact-name row-start-3">{{ t(`pokemon.training.${g.label}`) }}</span>
            <span class="title-fit row-start-1" :style="{ '--em': gendersEm }">{{ percent.format(g.share / 100) }}</span>
          </span>
          <span aria-hidden="true" class="shares"><span v-for="g in genders" :key="g.label" :style="{ width: `${g.share}%` }"></span></span>
        </dd>
      </div>
    </dl>
  </section>

  <!-- CATCH CALCULATOR -->
  <section :class="SECTION">
    <h2 :class="TITLE">{{ t('pokemon.sections.catch') }}</h2>
    <CatchCalculator :catch-rate="entry.training.catchRate" :types="entry.types" />
  </section>
</template>

<style scoped>
.not-wild { display: grid; gap: 10px; }
.games { grid-template-columns: minmax(0, 1fr); }
/* four games beside the text leave a cover less than its width */
.games a { min-width: 0; }
.games a > :first-child { max-width: 100%; }

/* The places. A long list scrolls in its own box; its last line is filled, whatever is left for it. */
.places { --n: 1; display: flex; flex-wrap: wrap; gap: 10px; }
.beside-map { max-height: 32.5rem; overflow-y: auto; }
/* there is more below: the lower edge of the list, which is that of its column, fades into the page */
.cut::after {
  position: absolute;
  inset: auto 0 0;
  height: 72px;
  background: linear-gradient(transparent, var(--ground));
  content: '';
  pointer-events: none;
}
.place {
  display: flex;
  min-width: 0;
  flex: 1 0 calc((100% - (var(--n) - 1) * 10px) / var(--n));
  flex-direction: column;
  justify-content: center;
  padding: 12px 16px 14px;
  border-radius: 10px;
  background: var(--panel);
}
.name { font-size: 1.8125rem; }
.ways { display: flex; flex-direction: column; gap: 12px; margin-top: 8px; font-size: 0.9375rem; }
.chance { font-size: 2rem; }
.bar { flex-basis: 100%; height: 8px; overflow: hidden; border-radius: 3px; background: var(--line); }
.bar > span { display: block; min-width: 6px; height: 100%; border-radius: 3px; background: #fff; }

/* a value and under it its name, which comes first in the page */
.fact {
  display: flex;
  flex-direction: column-reverse;
  justify-content: space-between;
  gap: 6px;
  padding: 14px 16px;
  border-radius: 10px;
  background: var(--panel);
}
.fact dt, .fact-name { color: var(--soft); font: 400 0.9375rem / 1.35 var(--font-body); text-transform: none; }
.genders { display: grid; flex: 1; grid-template: auto 1fr auto / 1fr 1fr; gap: 6px 12px; }
.genders > span:nth-child(2) > span { text-align: right; }
.genders .fact-name { font-size: min(0.9375rem, 14cqi); }
.shares { display: flex; height: 6px; gap: 3px; grid-area: 2 / 1 / auto / -1; align-self: center; }
.shares > span { border-radius: 3px; background: #fff; }
.shares > :first-child { background: var(--bar); }
.fact dd { --max: 2.25rem; line-height: 0.95; }

@media (width >= 40rem) {
  .games { grid-template-columns: repeat(var(--n), minmax(0, 1fr)); }
  .places { --n: min(2, var(--per-line)); }
  .sparse .place { padding: 18px 22px 22px; }
  .sparse .name { font-size: 2.75rem; }
  .sparse .ways { gap: 18px; margin-top: 14px; font-size: 1.0625rem; }
  .sparse .chance { font-size: 4rem; }
  .sparse .bar { height: 12px; }
}
@media (width >= 48rem) {
  .not-wild { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .many-games { grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); }
}
@media (width >= 64rem) {
  .not-wild { gap: 14px; }
  .places { --n: var(--per-line); }
  .fact { padding: 18px 20px; }
  .fact dd { --max: 2.75rem; }
}
@media (width < 80rem) {
  .cut { position: relative; } /* beside the map it is absolute */
}
@media (width >= 80rem) {
  .beside-map { display: grid; min-height: 0; max-height: none; flex: 0 1 auto; align-content: stretch; }
  .beside-map.grows { flex-grow: 1; }
}
</style>
