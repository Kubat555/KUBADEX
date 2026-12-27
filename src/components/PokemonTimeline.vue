<script setup>
// The Pokémon of the page through time: what changed in each generation. From 1280px a track of the games, one stop is chosen
// and told in the panel below, beside a track of two or three; narrower, every stop is open and leads to the Pokémon in the
// game of that time.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { cartridge } from '../lib/cartridges'
import { dexLabel, flavorOf } from '../lib/gameDex'
import { pokemonPath } from '../lib/paths'
import { allFitTriple, drawingOf, placeIn } from '../lib/spriteBounds'
import { spriteFit, spriteSlot } from '../lib/spriteSets'
import { lineEm, wordEm } from '../lib/titleSize'
import { dexNo } from '../lib/utils'
import Btn from './ui/Btn.vue'
import GameSprite from './ui/GameSprite.vue'
import Icon from './ui/Icon.vue'

const props = defineProps({
  stops: { type: Array, required: true }, // of timeline(), two at least
  name: { type: String, required: true },
  entry: { type: Object, required: true }, // v2 file of the Pokémon or form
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
  const { name, year, spriteSet } = cartridge(stop.game)
  const { from, text } = flavorOf(props.entry, stop.game)
  return {
    ...stop,
    name,
    year,
    spriteSet,
    when: t('pokemon.time.where', { gen: GENERATIONS[stop.gen - 1], year }),
    number: stop.regional
      ? `${dexLabel(stop.game, stop.regional.dex, t)} ${dexNo(stop.regional.number)}`
      : t('pokemon.time.notInDex', { game: name }),
    sentences: stop.news.map(sentence),
    text,
    source: from === stop.game ? null : t('pokemon.flavorFrom', { game: cartridge(from).name }),
  }
}))

// --- the chosen stop: that of the page, in National the last one ---
const chosen = ref(0)
const timelines = ref(0) // how many were shown: of another one the panel is new, or a screen reader would read it out unasked
watch(() => props.stops, (stops) => {
  timelines.value++
  const here = stops.findIndex(({ isHere }) => isHere)
  chosen.value = here === -1 ? stops.length - 1 : here
}, { immediate: true })

// On a stop ← and → go through time, not to the next Pokémon as elsewhere on the page. `to` is the stop beside the one with the
// focus: that is not always the chosen one, Tab goes through all of them.
const track = ref(null)
function onArrow(event, to) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
  event.preventDefault()
  if (!props.stops[to]) return
  chosen.value = to
  track.value.children[to].querySelector('button').focus()
}

// --- layout: the breakpoints of the classes ---
function useMedia(query) {
  const list = window.matchMedia(query)
  const matches = ref(list.matches)
  const update = () => { matches.value = list.matches }
  list.addEventListener('change', update)
  onBeforeUnmount(() => list.removeEventListener('change', update))
  return matches
}
const isLarge = useMedia('(min-width: 64rem)')
const hasTrack = useMedia('(min-width: 80rem)')
const isWidest = useMedia('(min-width: 90rem)')

// Two or three stops over the whole page would be long fields with a small sprite in each: their track is this wide, in px, and
// the panel stands beside it.
const besideWidth = computed(() => {
  if (!hasTrack.value || props.stops.length > 3) return null
  return isWidest.value ? 540 : 456
})

// The tile of a sprite and the gap between two on the track, in px. The fewer stops, the wider the tiles, and the higher they may
// be. In the list they are squares, on the track they share the width of the page, here at its narrowest (`wrap` in main.css).
// Beside the panel they are at least this high and as high as the panel lets them be.
const tile = computed(() => {
  if (!hasTrack.value) {
    const side = isLarge.value ? 128 : 96
    return { width: side, height: side, gap: 0 }
  }
  const n = props.stops.length
  const [page, gap] = isWidest.value ? [1312, 14] : [1152, 8]
  const height = besideWidth.value ? 208 : n <= (isWidest.value ? 7 : 6) ? 160 : 144
  return { width: ((besideWidth.value ?? page) - gap * (n - 1)) / n, height, gap }
})

// The sprites are up to 13 files, so they wait until the block is close. The texts are always there.
const root = ref(null)
const isNear = ref(false)
let observer = null
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => { isNear.value = entry.isIntersecting }, { rootMargin: '600px 0px' })
  observer.observe(root.value)
})
onBeforeUnmount(() => observer.disconnect())

// The drawings of all stops, in their order; null while they are on the way.
const drawings = shallowRef(null)
watch([isNear, () => props.stops], async ([near, stops]) => {
  drawings.value = null
  if (!near) return
  const list = await Promise.all(stops.map(({ game, row }) => drawingOf(cartridge(game).spriteSet, row.slug)))
  if (stops === props.stops) drawings.value = list
}, { immediate: true })
/** For every stop `sprite`, props of its GameSprite, and `grow`, how far its tile reaches into the gaps; null = not yet. */
const places = computed(() => {
  if (!drawings.value) return items.value.map(() => null)
  const sprites = items.value.map(({ spriteSet }, i) => ({ set: spriteSet, drawing: drawings.value[i] }))
  const { width, height, gap } = tile.value
  const room = hasTrack.value ? { width: width - 2, height: height - 8 } : tile.value
  // ×3 for all or for none: next to each other the pixels of the games must not have quite different sizes
  const largest = allFitTriple(sprites, room) ? 3 : 2
  return sprites.map(({ set, drawing }) => {
    if (!drawing || !spriteSlot(set).isPixelArt) return { sprite: placeIn(tile.value, set, drawing), grow: 0 }
    const sprite = placeIn(room, set, drawing, largest)
    const canvas = spriteFit(set, 1).width
    if (!hasTrack.value || sprite.box > canvas) return { sprite, grow: 0 }
    // It fits only at ×1. On a screen of density 1, where ×1.5 is not possible, that is half of its neighbours: if the horns or
    // the wings are only a few pixels too wide, the tile becomes wider instead.
    const larger = placeIn({ ...room, width: width + 8 }, set, drawing, largest)
    const over = drawing.width * (larger.box / canvas) - room.width
    return { sprite: larger, grow: Math.min(Math.max(0, Math.ceil(over / 2)), gap / 2) }
  })
})
</script>

<template>
  <section ref="root" class="flex flex-col gap-5 lg:gap-7.5">
    <div class="@container">
      <h2 class="title-fit font-display text-balance [--max:2.875rem] lg:[--max:4rem]" :style="{ '--em': wordEm(t('pokemon.time.title', { name })) }">
        {{ t('pokemon.time.title', { name }) }}
      </h2>
    </div>

    <div v-if="hasTrack" class="track" :class="{ beside: besideWidth }" :style="besideWidth && { '--track': `${besideWidth}px` }">
      <ol
        ref="track"
        class="-mx-1 grid min-[90rem]:-mx-1.75"
        :style="{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }"
      >
        <li v-for="(stop, i) in items" :key="stop.game" class="min-w-0" :aria-current="stop.isHere ? 'true' : null">
          <button
            type="button"
            :aria-pressed="i === chosen"
            class="group flex size-full cursor-pointer flex-col rounded-lg text-center"
            @click="chosen = i"
            @keydown.left="onArrow($event, i - 1)"
            @keydown.right="onArrow($event, i + 1)"
          >
            <span class="flex w-full flex-1 px-1 min-[90rem]:px-1.75">
              <span
                :data-game="stop.game"
                class="lift on-field flex flex-1 items-center justify-center rounded-lg group-hover:-translate-y-1 group-hover:brightness-108"
                :class="{ 'ring-4 ring-accent': i === chosen }"
                :style="{ minHeight: `${tile.height}px`, marginInline: `-${places[i]?.grow ?? 0}px` }"
              >
                <GameSprite v-if="places[i]" :set="stop.spriteSet" :slug="stop.row.slug" v-bind="places[i].sprite" class="pointer-events-none absolute items-center!" />
              </span>
            </span>
            <!-- the line of time; a stop that is not the first or the last one has both halves -->
            <span aria-hidden="true" class="flex w-full items-center pt-4.5 pb-3.5">
              <span class="h-1 flex-1" :class="{ 'bg-line': i > 0 }"></span>
              <span
                class="knot size-4.5"
                :class="i === chosen ? 'bg-accent' : stop.isHere ? 'bg-white' : 'bg-bar/60 group-hover:bg-bar'"
              ></span>
              <span class="h-1 flex-1" :class="{ 'bg-line': i < items.length - 1 }"></span>
            </span>
            <span class="@container w-full px-1">
              <span class="title-fit block font-display leading-6! whitespace-nowrap [--max:1.75rem]" :style="{ '--em': lineEm(stop.name) }">{{ stop.name }}</span>
            </span>
            <span class="w-full pt-1.75 text-[0.9375rem] leading-tight font-semibold" :class="i === chosen ? 'text-accent' : stop.isHere ? 'text-white' : 'text-soft'">
              {{ stop.year }}
            </span>
          </button>
        </li>
      </ol>

      <!-- All panels lie on one place and one of them is seen: it is as high as the highest, so nothing moves under the mouse
           from stop to stop. -->
      <div :key="timelines" class="on-panel grid rounded-[10px]" aria-live="polite">
        <div
          v-for="(stop, i) in items" :key="stop.game"
          class="panel grid px-8.5 py-7.5"
          :class="{ invisible: i !== chosen }"
        >
          <!-- the name on one line: with one of two lines among them all panels would be higher -->
          <div class="@container flex flex-col gap-2.5">
            <h3 class="title-fit font-display leading-[0.82] whitespace-nowrap [--max:4.25rem]" :style="{ '--em': lineEm(stop.name) }">{{ stop.name }}</h3>
            <p class="text-[1.0625rem] leading-snug font-semibold">{{ stop.when }}<br />{{ stop.number }}</p>
            <p v-if="stop.isHere" class="mt-1.5 text-[1.0625rem] font-bold text-accent">{{ t('pokemon.time.here') }}</p>
            <Btn v-else primary :to="pokemonPath(stop.game, stop.row)" class="open">{{ t('pokemon.time.open', { game: stop.name }) }}<Icon name="arrow-right" /></Btn>
          </div>
          <div class="flex flex-col gap-3.5">
            <h4 class="text-[0.9375rem] font-semibold text-soft">{{ t('pokemon.time.changed') }}</h4>
            <ul class="flex flex-col gap-2.5 text-lg leading-[1.35]">
              <li v-for="text in stop.sentences" :key="text" class="flex gap-2.5">
                <span aria-hidden="true" class="mt-[0.45em] size-2 shrink-0 bg-accent"></span>{{ text }}
              </li>
            </ul>
          </div>
          <p class="text-lg leading-normal text-pretty">
            {{ stop.text }}
            <span v-if="stop.source" class="mt-1 block text-[0.9375rem] text-soft">{{ stop.source }}</span>
          </p>
        </div>
      </div>
    </div>

    <!-- The line runs down; with two columns it goes on at the top of the second one. -->
    <ol
      v-else
      class="grid gap-x-6 sm:grid-flow-col sm:grid-cols-2 sm:grid-rows-[repeat(var(--rows),auto)]"
      :style="{ '--rows': Math.ceil(items.length / 2) }"
    >
      <li
        v-for="(stop, i) in items" :key="stop.game"
        :aria-current="stop.isHere ? 'true' : null"
        class="stop group relative grid items-start gap-4 rounded-lg"
      >
        <span
          v-if="i < items.length - 1"
          aria-hidden="true"
          class="absolute bottom-0 w-1 bg-line"
          :class="{ 'sm:hidden': i === Math.ceil(items.length / 2) - 1 }"
          :style="{ top: `${tile.height}px`, left: `${tile.width / 2 - 2}px` }"
        ></span>
        <span
          :data-game="stop.game"
          class="on-field flex items-center justify-center rounded-lg"
          :class="stop.isHere ? 'ring-4 ring-accent' : 'group-hover:brightness-108'"
          :style="{ width: `${tile.width}px`, height: `${tile.height}px` }"
        >
          <GameSprite v-if="places[i]" :set="stop.spriteSet" :slug="stop.row.slug" v-bind="places[i].sprite" class="pointer-events-none items-center!" />
        </span>
        <div class="flex min-w-0 flex-col gap-1.75 pt-0.5">
          <div class="flex gap-2">
            <h3 class="@container flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5">
              <!-- the link is as large as the whole stop -->
              <component
                :is="stop.isHere ? 'span' : 'RouterLink'"
                :to="stop.isHere ? undefined : pokemonPath(stop.game, stop.row)"
                class="title-fit font-display outline-none [--max:2rem]"
                :class="{ 'after:absolute after:inset-0': !stop.isHere }"
                :style="{ '--em': lineEm(stop.name) }"
              >{{ stop.name }}</component>
              <span class="text-[0.9375rem] font-semibold" :class="stop.isHere ? 'text-accent' : 'text-soft'">
                {{ stop.isHere ? t('pokemon.time.hereYear', { year: stop.year }) : stop.year }}
              </span>
            </h3>
            <!-- on a phone nothing else tells that the stop can be pressed -->
            <Icon v-if="!stop.isHere" name="chevron-down" class="more" />
          </div>
          <ul class="flex flex-col gap-1.25 text-[0.96875rem] leading-[1.35]">
            <li v-for="text in stop.sentences" :key="text" class="flex gap-2.5">
              <span aria-hidden="true" class="mt-[0.45em] size-2 shrink-0 bg-accent"></span>{{ text }}
            </li>
          </ul>
        </div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.knot { border-radius: 4px; box-shadow: 0 0 0 5px var(--ground); } /* a gap in the line of time */
.track { display: grid; gap: 1.875rem; }
.panel { grid-area: 1 / 1; gap: 1.5rem 2.75rem; grid-template-columns: minmax(min(18.5rem, 33%), 0.9fr) minmax(0, 1.05fr) minmax(0, 1.25fr); } /* the button needs 18.5rem */
.open { align-self: start; margin-top: 0.375rem; padding-inline: 1.125rem; }
/* beside the track: two columns and the text under both; one column if the letters of the browser are very large */
.beside { grid-template-columns: var(--track) minmax(0, 1fr); }
.beside .panel { gap: 1.5rem 2.25rem; grid-template: auto 1fr / repeat(auto-fit, minmax(min(100%, 17rem), 1fr)); }
.beside .panel > :last-child { grid-column: 1 / -1; }
.stop { grid-template-columns: auto minmax(0, 1fr); padding-bottom: 1.125rem; }
.stop:last-child { padding-bottom: 0; }
@media (width >= 40rem) { .stop { padding-bottom: 1.5rem; } }
.more { margin-top: 0.3125rem; rotate: -90deg; } /* in the middle of the capitals of the name */
@media (width >= 40rem) { .more { display: none; } }
.stop:has(:focus-visible) { outline: 3px solid var(--ring); outline-offset: 2px; }
</style>
