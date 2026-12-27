<script setup>
import { ref, shallowRef, computed, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import porygon2 from '../assets/shell/porygon2.webp'
import { loadLocations, loadRows, loadYields } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { wayAt } from '../lib/encounterWays'
import { GAMES } from '../data/games'
import { STAT_ORDER } from '../lib/utils'
import { rankHotspots } from '../lib/evHotspots'
import { dexList, eraRows } from '../lib/gameDex'
import { lineEm } from '../lib/titleSize'
import { useQueryState } from '../composables/useQueryState'
import { FONT_SCALE, REM, useWidth } from '../composables/useWidth'
import kantoMap from '../data/maps/kanto.json'
import hoennMap from '../data/maps/hoenn.json'
import GameCovers from '../components/GameCovers.vue'
import HotspotTiles from '../components/HotspotTiles.vue'
import Band from '../components/ui/Band.vue'
import Btn from '../components/ui/Btn.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Icon from '../components/ui/Icon.vue'
import Skeleton from '../components/ui/Skeleton.vue'

const props = defineProps({ game: { type: String, required: true } })

const { t } = useI18n()

// the chosen stat lives in the URL query (shareable, restored by Back); Speed, the default, is left out of it
const EV_SCHEMA = { stat: { kind: 'enum', values: STAT_ORDER, default: 'spe' } }
const { state: filters, set } = useQueryState(EV_SCHEMA, { routeName: 'ev' })
const stat = computed(() => filters.value.stat)

const data = shallowRef(null) // { game, file: loadLocations(), yields: loadYields(), rows: loadRows() }
const loading = ref(false)
const failed = ref(false) // the data could not be loaded: an error screen with a retry, not an endless skeleton

// a retry keeps the error screen (its button busy) until the answer comes; api.js never caches a failed request
async function load() {
  const { game } = props
  loading.value = true
  try {
    const [file, yields, rows] = await Promise.all([loadLocations(game), loadYields(), loadRows()])
    if (game !== props.game) return
    data.value = { game, file, yields, rows }
    failed.value = false
  } catch {
    if (game === props.game) failed.value = true
  } finally {
    if (game === props.game) loading.value = false
  }
}
// The list of the game before stays on screen until that of the new one is there.
watch(() => props.game, load, { immediate: true })

const maps = { kanto: kantoMap, hoenn: hoennMap }
/** The places of rankHotspots() with what the cards show: the `way` of the method and the `row` of every Pokémon. */
const hotspots = computed(() => {
  if (!data.value) return []
  const { game, file, yields, rows } = data.value
  const { places } = maps[GAMES[game].region]
  const rowById = new Map(dexList(eraRows(rows, game), game, null).map(({ number, row }) => [number, row]))
  return rankHotspots({ file, places, yields, stat: stat.value }).map((spot) => {
    const { icon, key } = wayAt(spot.method, places.find(({ slug }) => slug === spot.slug))
    return {
      ...spot,
      icon,
      way: [t(key), spot.area].filter(Boolean).join(', '),
      mons: spot.mons.map((mon) => ({ ...mon, row: rowById.get(mon.id) })),
    }
  })
})
const spriteSet = computed(() => cartridge(data.value.game).spriteSet)
const share = ({ ev }) => `${(ev / hotspots.value[0].ev) * 100}%`

// --- the size of the cards ---

const list = useTemplateRef('list')
const width = useWidth(list)
const screen = computed(() => (width.value < 700 * FONT_SCALE ? 'phone' : width.value < 1100 * FONT_SCALE ? 'middle' : 'wide'))

// px at the usual font size: the number, the name, the EVs, the gap, the way, the bar
const HEADS = {
  phone: { second: [100, 46, 52, 14, 15, 9], third: [100, 40, 52, 14, 15, 9], other: [64, 30, 44, 14, 15, 8] },
  middle: { second: [140, 80, 96, 22, 18, 12], other: [84, 34, 52, 14, 15, 8] },
  wide: { second: [160, 92, 110, 22, 18, 12], other: [84, 34, 52, 14, 15, 8] },
}
/** Which card a place gets: a wide screen has the third one beside the second, so it is higher than the others. */
const cardOf = (i) => ['first', 'second', screen.value === 'middle' ? 'other' : 'third'][i] ?? 'other'

/** The width of a name in two lines, broken where they are shortest. */
function twoLinesEm(name) {
  const words = name.split(' ')
  const line = (from, to) => lineEm(words.slice(from, to).join(' '))
  return Math.min(...words.map((_, i) => Math.max(line(0, i), line(i))))
}

/** Inner width of card `i` in px. */
function roomOf(i) {
  if (screen.value === 'phone') return width.value - 32
  const lines = i === 1 ? (screen.value === 'middle' ? 1 : 1.5) : (screen.value === 'middle' ? 2 : 3)
  return (width.value + 14) / lines - 14 - 40
}

/** Design px → px of this browser: they grow with its font, as long as a card is wide enough for that. */
const scaleOf = (i) => Math.min(REM / 16, roomOf(i) / 300)

/** The head of a card as CSS variables. The name stands in one line, or in two if one would make it much smaller. */
function headOf({ label, ev }, i) {
  const heads = HEADS[screen.value]
  const [number, name, value, gap, way, bar] = heads[cardOf(i)] ?? heads.other
  const scale = scaleOf(i)
  const free = roomOf(i) - (lineEm(String(i + 1)) * number + lineEm(ev.toFixed(2)) * value) * scale - 2 * gap
  const isOneLine = free / lineEm(label) >= name * scale * 0.75
  const sizes = { '--number': number, '--max': name, '--value': value, '--way': way, '--note': screen.value === 'phone' ? 13 : 14 }
  return {
    isOneLine,
    style: {
      ...Object.fromEntries(Object.entries(sizes).map(([key, px]) => [key, `${px * scale}px`])),
      '--em': isOneLine ? lineEm(label) : twoLinesEm(label),
      '--gap': `${gap}px`,
      '--bar': `${bar}px`,
    },
  }
}

/** The best place on a small tablet: its name takes two lines, and what it gives stands below the number, as wide as both. */
const isNarrowBest = computed(() => screen.value === 'middle' && width.value < 900)
/** The width of the tiles of the best place. They stand beside its name, and three of them get more room if there is any. */
const bestTiles = computed(() => {
  if (screen.value === 'phone') return width.value - 32
  if (screen.value === 'middle') return isNarrowBest.value ? 290 : 360
  return hotspots.value[0].mons.length > 2 && width.value > 1250 ? 640 : 484
})

const cards = computed(() => hotspots.value.map((spot, i) => {
  // from here on the cards are equal: three in a line, or two
  const [start, perLine] = screen.value === 'wide' ? [3, 3] : [2, 2]
  const line = i - ((i - start) % perLine)
  return {
    ...spot,
    card: cardOf(i),
    head: headOf(spot, i),
    room: i ? roomOf(i) : bestTiles.value,
    isTall: hotspots.value.slice(line, line + perLine).some(({ mons }) => mons.length > 1),
  }
}))

const bestSizes = computed(() => (screen.value === 'phone'
  ? Object.fromEntries(Object.entries({ '--number': 214, '--max': 74, '--value': 92, '--text': 15 }).map(([key, px]) => [key, `${px * scaleOf(0)}px`]))
  : null))
const bestName = computed(() => {
  const { label } = hotspots.value[0]
  const isOneLine = screen.value !== 'phone' && !isNarrowBest.value
  return { class: { 'whitespace-nowrap': isOneLine }, style: { '--em': isOneLine ? lineEm(label) : twoLinesEm(label) } }
})

const NOTES = [['1', 'once'], ['×2', 'brace'], ['×2', 'pokerus']]
</script>

<template>
  <div>
    <Band
      :title="t('ev.heading')"
      art="swellow"
      art-class="art-ev"
      class="max-sm:[&_h1]:max-w-80 max-sm:[&_h1]:pt-19 lg:max-xl:[&_h1]:max-w-100"
    >
      <span class="sm:hidden">{{ t('ev.leadShort') }}</span>
      <span class="max-sm:hidden">{{ t('ev.lead') }}</span>
      <template #side><GameCovers :game="game" /></template>
    </Band>

    <div class="wrap flex flex-col gap-4.5 pt-4.5 pb-10 sm:gap-6.5 sm:pt-6.5 sm:pb-18">
      <div role="group" :aria-label="t('ev.stat')" class="grid grid-cols-3 gap-2 md:grid-cols-6 lg:gap-3">
        <button
          v-for="s in STAT_ORDER"
          :key="s"
          type="button"
          :aria-pressed="s === stat"
          class="@container h-13 cursor-pointer rounded-lg px-1.5 sm:h-15 xl:h-17"
          :class="s === stat ? 'on-accent' : 'press bg-panel text-white'"
          @click="set({ stat: s })"
        >
          <span class="title-fit block font-display leading-none whitespace-nowrap [--max:1.75rem] xl:[--max:2.375rem]" :style="{ '--em': lineEm(t(`stats.${s}`)) }">{{ t(`stats.${s}`) }}</span>
        </button>
      </div>

      <div ref="list">
        <div v-if="failed" class="on-panel rounded-[10px]">
          <EmptyState :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')">
            <template #picture><img :src="porygon2" alt="" width="128" height="128" class="pixelated" /></template>
            <template #actions><Btn primary :disabled="loading" :aria-busy="loading" @click="load">{{ t('common.retry') }}</Btn></template>
          </EmptyState>
        </div>

        <div v-else-if="!data" aria-busy="true" class="grid gap-2.5 sm:grid-cols-6 sm:gap-3.5">
          <p class="sr-only">{{ t('common.loading') }}</p>
          <Skeleton :h="304" :rounded="10" class="sm:col-span-6" />
          <Skeleton :h="400" :rounded="10" class="sm:col-span-4" />
          <Skeleton :h="400" :rounded="10" class="sm:col-span-2" />
        </div>

        <div v-else-if="!hotspots.length" class="on-panel rounded-[10px]">
          <EmptyState :title="t('ev.empty')" :hint="t('ev.emptyHint')" />
        </div>

        <ol v-else class="cards grid gap-2.5" :class="`is-${screen}`">
          <li
            v-for="({ slug, label, icon, way, ev, mons, card, head, room, isTall }, i) in cards"
            :key="slug"
            class="rounded-[10px]"
            :class="[`is-${card}`, card === 'first' ? 'on-field' : 'on-panel']"
            :style="card === 'first' ? { gridTemplateColumns: screen === 'phone' ? null : `minmax(0, 1fr) ${room}px` } : head.style"
          >
            <template v-if="card === 'first'">
              <div class="best" :class="{ 'is-narrow': isNarrowBest }" :style="bestSizes">
                <span class="rank font-display text-accent">{{ i + 1 }}</span>
                <h2 class="@container min-w-0">
                  <span class="title-fit block font-display" v-bind="bestName">{{ label }}</span>
                </h2>
                <p v-if="screen === 'phone'" class="way flex items-center gap-2 leading-tight font-semibold"><Icon :name="icon" />{{ way }}</p>
                <div class="value flex min-w-0 items-end font-semibold">
                  <span class="shrink-0 font-display">{{ ev.toFixed(2) }}</span>
                  <div class="flex flex-col gap-2.5 leading-tight">
                    <p v-if="screen !== 'phone'" class="flex items-start gap-2"><Icon :name="icon" :size="24" />{{ way }}</p>
                    <p class="text-pretty">{{ t('ev.perEncounter', { stat: t(`stats.${stat}`) }) }}</p>
                  </div>
                </div>
                <span aria-hidden="true" class="bar rounded-full bg-white" />
              </div>
            </template>
            <template v-else>
              <div class="head flex items-end">
                <span class="rank font-display text-accent">{{ i + 1 }}</span>
                <div class="@container flex min-w-0 flex-1 flex-col gap-2">
                  <h2 class="title-fit font-display leading-[0.84]" :class="{ 'whitespace-nowrap': head.isOneLine }">{{ label }}</h2>
                  <p class="way flex items-start gap-1.5 leading-tight font-semibold"><Icon :name="icon" :size="19" />{{ way }}</p>
                </div>
                <p class="value flex shrink-0 flex-col items-end gap-2">
                  <span class="font-display">{{ ev.toFixed(2) }}</span>
                  <span class="text-(length:--note) leading-none text-soft">{{ t('ev.per') }}</span>
                </p>
              </div>
              <span aria-hidden="true" class="bar block overflow-hidden rounded-full bg-line">
                <span class="block h-full rounded-full bg-white" :style="{ width: share({ ev }) }" />
              </span>
            </template>
            <HotspotTiles :mons :game :sprite-set="spriteSet" :card :screen :room :is-tall="isTall" />
          </li>
        </ol>
      </div>

      <ul class="grid gap-2.5 sm:gap-3.5 md:grid-cols-[1.5fr_1fr_1fr] lg:grid-cols-3">
        <li v-for="[sign, note] in NOTES" :key="note" class="on-panel flex items-center gap-4 rounded-[10px] px-4 py-4.5 sm:gap-5.5 sm:px-6.5 sm:py-6">
          <span class="min-w-15.5 shrink-0 font-display text-[4.5rem] leading-[0.76] sm:min-w-0 lg:text-[6.5rem]">{{ sign }}</span>
          <span class="text-[0.96875rem] leading-[1.4] font-medium text-pretty lg:text-lg">{{ t(`ev.notes.${note}`) }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<style>
/* The place of the picture in the band, counted from the edges of the `wrap`. */
.art-ev {
  top: -1.625rem; right: 0.125rem; width: 14rem;
  @media (width >= 40rem) { right: -0.125rem; }
  @media (width >= 48rem) { top: -1.75rem; right: 0.25rem; width: 16.5rem; }
  @media (width >= 64rem) { top: -2rem; right: 22.25rem; width: 16.5rem; }
  @media (width >= 80rem) { top: -1.75rem; right: 27.5rem; width: 20.75rem; }
  @media (width >= 90rem) { top: -1rem; right: 28.25rem; width: 25.625rem; }
}
</style>

<style scoped>
.cards.is-middle { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.cards.is-wide { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px; }

li { min-width: 0; }
.cards > li { display: grid; gap: 15px; padding: 18px 16px 16px; }
:is(.is-middle, .is-wide) > li { padding: 20px; gap: 18px; }

/* Head, bar and tiles of the cards in one line begin at the same height. */
:is(.is-middle, .is-wide) > li:not(.is-first) { grid-row: span 3; grid-template-rows: subgrid; }
.is-wide > li { grid-column: span 2; }
.is-wide > .is-second { grid-column: span 4; }
/* It is beside a card with a larger head: its own begins at the top, and its tiles fill the rest. */
.is-wide > li.is-third { grid-template-rows: auto auto 1fr; }
.is-middle > .is-second { grid-column: 1 / -1; }
.cards > .is-first { grid-column: 1 / -1; align-items: stretch; }

.head { gap: var(--gap); }
.head .way { overflow-wrap: anywhere; }
.rank { font-size: var(--number); line-height: 0.74; letter-spacing: -0.02em; pointer-events: none; } /* its letters are higher than its box: they would lie over the buttons above */
.way { font-size: var(--way); }
.value > :first-child { font-size: var(--value); line-height: 0.76; }
.bar { height: var(--bar); }

/* The best place: a big number, and its Pokémon as high as the card. */
.best { display: grid; grid-template-columns: auto minmax(0, 1fr); min-width: 0; }
.best h2 { line-height: 0.8; }
.best .value { gap: 20px; font-size: var(--text); }
.best .bar { grid-column: 1 / -1; }

.is-phone .best { --way: 1rem; --bar: 12px; gap: 20px 16px; }
.is-phone .best .rank { grid-row: span 2; align-self: end; }
.is-phone .best h2 { align-self: end; }
.is-phone .best .way { margin-top: -7px; }
.is-phone .best .value { grid-column: 1 / -1; gap: 12px; }
.is-phone .best .value > div { max-width: 7.5em; }

.is-middle .best { --number: 12.5rem; --max: 5.75rem; --value: 5.5rem; --text: 1.0625rem; --bar: 12px; }
.is-wide .best { --number: 18.125rem; --max: 7.625rem; --value: 8.25rem; --text: 1.25rem; --bar: 14px; }
:is(.is-middle, .is-wide) > .is-first { column-gap: 34px; }
:is(.is-middle, .is-wide) .best { grid-template-rows: auto 1fr auto; gap: 18px 28px; }
:is(.is-middle, .is-wide) .best .rank { grid-row: span 2; margin-top: 8px; line-height: 0.67; }
:is(.is-middle, .is-wide) .best h2 { margin-top: 2px; line-height: 0.76; }
.is-middle .best.is-narrow .rank { grid-row: 1; }
.is-middle .best.is-narrow .value { grid-column: 1 / -1; }
/* 0.67 is the height of the capitals: name and EVs together are as high as the number. */
.is-wide .best { grid-template-rows: auto auto 1fr; row-gap: 24px; }
.is-wide .best :is(h2, .value > :first-child) { line-height: 0.67; }
.is-wide .best h2 { margin-top: 8px; }
.is-wide .best .bar { align-self: end; }
</style>
