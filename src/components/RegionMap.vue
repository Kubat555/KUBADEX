<script setup>
// The map of a region: its places as tiles on the land, in a blue sea. As wide as its parent. From 1100px the cells are 62px
// high, below that 46px. The whole map is there as long as its cells are at least 41px wide; in less room they are 46px,
// enough for a finger, and the map moves sideways, with the chosen place in the middle.
// Slots: `head` stands in the sea above the map and gets `{ width, isWide }`; `beside` is at the right end of the legend.
import { computed, onActivated, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useWidth } from '../composables/useWidth'
import { coast } from '../lib/coast'
import { prefersLessMotion } from '../lib/motion'
import { lineEm } from '../lib/titleSize'
import GameSprite from './ui/GameSprite.vue'
import Icon from './ui/Icon.vue'

const props = defineProps({
  map: { type: Object, required: true },
  /** Highlighted places, yellow while the others step back: { [slug]: { lines } }. The lines, strings, are the tooltip. */
  highlights: { type: Object, default: () => ({}) },
  selected: { type: String, default: null },
  /** the places are buttons, and below 856px the sea is as wide as the window; else the map is a picture */
  interactive: { type: Boolean, default: true },
  legend: { type: Boolean, default: true },
  spriteSet: { type: String, default: null }, // of the game: then Wailord swims in the sea
})
const emit = defineEmits(['select'])

const { t } = useI18n()

const PAD = 14 // sea around the grid, left and right; above and below the coast needs a little more
const WIDE = 1100
const CELL = 46
const MIN_CELL = 41 // Hoenn, the widest map, in a window of 768px

// What only the drawing needs: the last row with mountains, trees grow south of it; and where Wailord swims, in cells.
const SCENERY = {
  hoenn: { hills: 5, wailord: { wide: [14.15, 9.45], narrow: [8.3, 11] } },
  kanto: { hills: 4, wailord: { wide: [0.3, 9], narrow: [0.05, 9] } },
}

// A little darker than the types: on the land of FireRed and Ruby they would be lost.
const darker = (type) => `color-mix(in srgb, var(--color-type-${type}) 82%, black)`
const KINDS = {
  city: { fill: '#fff', ink: 'var(--color-on-light)', icon: 'city' },
  route: { fill: 'var(--soft)', ink: 'var(--color-on-light)' },
  water: { fill: '#8fd0ff', ink: 'var(--color-on-light)', icon: 'wave' },
  cave: { fill: darker('ground'), ink: '#fff', icon: 'cave' },
  forest: { fill: '#5cc873', ink: 'var(--color-on-light)', icon: 'forest' },
  event: { fill: 'var(--color-type-poison)', ink: '#fff', icon: 'star' },
  landmark: { fill: darker('fighting'), ink: '#fff', icon: 'landmark' },
}
const YELLOW = { fill: 'var(--color-accent)', ink: 'var(--color-on-light)' }

const sea = ref(null)
const width = useWidth(sea)
const isWide = computed(() => width.value >= WIDE)
const scenery = computed(() => SCENERY[props.map.region])

/** The size of the grid on the page. Rows without land and places, at the upper and lower edge, are left out. */
const grid = computed(() => {
  const { grid: { w: cols }, land, places } = props.map
  const room = (width.value - 2 * PAD) / cols
  const cw = room < MIN_CELL ? CELL : room
  const ch = isWide.value ? 62 : CELL
  const rows = [...land.flatMap((row, y) => (row.includes('#') ? [y, y + 1] : [])), ...places.flatMap((p) => [p.y, p.y + (p.h ?? 1)])]
  const oy = 17 - Math.min(...rows) * ch
  return { cw, ch, ox: PAD, oy, width: cols * cw + 2 * PAD, height: oy + Math.max(...rows) * ch + (isWide.value ? 18 : 26) }
})
const at = (x, y) => ({ left: `${grid.value.ox + x * grid.value.cw}px`, top: `${grid.value.oy + y * grid.value.ch}px` })

const shore = computed(() => {
  const [water, ground] = isWide.value ? [{ grow: 13, round: 22 }, { grow: 3, round: 11 }] : [{ grow: 9, round: 15 }, { grow: 2, round: 8 }]
  return [
    { d: coast(props.map.land, { ...grid.value, ...water }), fill: '#3a80c4' },
    { d: coast(props.map.land, { ...grid.value, ...ground }), fill: 'var(--field)' },
  ]
})

const HILL = 'M0 21L8.5 5.5l4.7 8.5L16 9.5 24 21z'
const TREE = 'M12 1.5l6 8h-3l5.5 7.5H14v5h-4v-5H3.5L9 9.5H6z'
/** Mountains and trees where the land has no place. */
const wilds = computed(() => {
  const { map: { land, places } } = props
  const { cw, ch, ox, oy } = grid.value
  const isTaken = (x, y) => places.some((p) => x >= p.x && x < p.x + (p.w ?? 1) && y >= p.y && y < p.y + (p.h ?? 1))
  const size = isWide.value ? 42 : 28
  return land.flatMap((row, y) => [...row].flatMap((cell, x) => (cell === '#' && !isTaken(x, y)
    ? {
        d: y <= scenery.value.hills ? HILL : TREE,
        transform: `translate(${ox + (x + 0.5) * cw - size / 2} ${oy + (y + 0.5) * ch - size / 2}) scale(${size / 24})`,
      }
    : [])))
})

// --- the places ---

const hasHighlights = computed(() => Object.keys(props.highlights).length > 0)

const tiles = computed(() => {
  const { cw, ch } = grid.value
  const gap = isWide.value ? 2.5 : 1
  return props.map.places.map((place) => {
    const isChosen = place.slug === props.selected
    const highlight = props.highlights[place.slug]
    const { fill, ink } = isChosen || highlight ? YELLOW : KINDS[place.kind]
    const box = { width: (place.w ?? 1) * cw - 2 * gap, height: (place.h ?? 1) * ch - 2 * gap }
    return {
      place,
      isChosen,
      isDimmed: hasHighlights.value && !highlight,
      tooltip: [place.label, ...(highlight?.lines ?? [])].join('\n'),
      ...faceOf(place, box, isChosen),
      style: {
        ...at(place.x, place.y),
        margin: `${gap}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
        background: fill,
        color: ink,
      },
    }
  })
})

/** What is written on a tile: a big `number`, or the name in one or two `lines`; `icon` where the name does not say what it is. */
function faceOf({ label, kind }, box, isChosen) {
  const wide = isWide.value
  const number = label.match(/\d+/)?.[0]
  if (number) {
    const extra = label.match(/\((.+)\)/)?.[1] // Route 111 (Desert)
    return {
      number,
      numberStyle: textStyle(wide ? (isChosen ? 40 : 29) : (isChosen ? 31 : 22), [number], box, 18),
      icon: kind === 'water' ? 'wave' : null,
      iconSize: wide ? 17 : 14,
      lines: extra ? [extra] : [],
      lineStyle: extra ? textStyle(wide ? 17 : 13, [extra], box, 24) : null,
    }
  }
  const lines = linesOf(kind === 'city' ? label.replace(/ (City|Town)$/, '') : label)
  if (kind === 'city' || kind === 'route') return { lines, lineStyle: textStyle(wide ? 19.5 : 14, lines, box, 0) }
  const iconSize = wide ? 22 : 14
  return { icon: KINDS[kind].icon, iconSize, lines, lineStyle: textStyle(wide ? 15.5 : 13.5, lines, box, iconSize + 3) }
}

// The last word goes to the second line: "Cave of | Origin".
function linesOf(name) {
  const words = name.split(' ')
  return words.length === 1 ? words : [words.slice(0, -1).join(' '), words.at(-1)]
}

// These are the only titles that are not in capitals: small letters take 93% of the width at most (measured on all places).
const SMALL_LETTERS = 0.93
const TRACKING = -0.035 // em, for long words that would be too small otherwise

/** `max` px, growing with the font of the browser, as long as the lines fit into the tile; `taken` px of its height are not free. */
function textStyle(max, lines, box, taken) {
  const width = box.width - (isWide.value ? 6 : 2)
  const height = (box.height - taken) / (0.92 * lines.length)
  const em = (line) => lineEm(line) * SMALL_LETTERS
  const isTight = lines.some((line) => line.length > 8 && width / em(line) < max)
  const widest = Math.max(...lines.map((line) => em(line) + (isTight ? TRACKING * line.length : 0)))
  return {
    fontSize: `min(${max / 16}rem, ${Math.min(width / widest, height).toFixed(2)}px)`,
    letterSpacing: isTight ? `${TRACKING}em` : null,
  }
}

// --- a map that is wider than its place ---

const scroller = ref(null)
const middle = computed(() => {
  const { places } = props.map
  return places.find(({ slug }) => slug === props.selected) ?? places.find(({ slug }) => slug in props.highlights) ?? null
})
/** Without a place to show the map begins at its left edge, where nothing is cut. */
function centre(behavior = 'instant') {
  if (!scroller.value) return
  const { cw, ox } = grid.value
  const left = middle.value ? ox + (middle.value.x + (middle.value.w ?? 1) / 2) * cw - scroller.value.clientWidth / 2 : 0
  scroller.value.scrollTo({ left, behavior })
}
watch(grid, () => centre(), { flush: 'post' })
watch(middle, () => centre(prefersLessMotion() ? 'instant' : 'smooth'), { flush: 'post' })
onActivated(() => centre()) // an element that was out of the page comes back scrolled to 0
</script>

<template>
  <div>
    <div
      ref="sea"
      class="relative overflow-hidden rounded-[10px] bg-[#1c63ab] text-white"
      :class="{ 'is-open': interactive }"
    >
      <slot name="head" :width :is-wide="isWide" />

      <div ref="scroller" class="scroller overflow-x-auto overflow-y-hidden overscroll-x-contain">
        <div
          class="relative"
          :style="{ width: `${grid.width}px`, height: `${grid.height}px` }"
          :role="interactive ? 'group' : 'img'"
          :aria-label="interactive ? t('map.places') : map.label"
        >
          <svg aria-hidden="true" class="absolute inset-0 size-full">
            <path v-for="{ d, fill } in shore" :key="fill" :d="d" :style="{ fill }" />
            <path v-for="(wild, i) in wilds" :key="i" v-bind="wild" class="fill-[color-mix(in_srgb,var(--field)_78%,black)]" />
          </svg>
          <GameSprite
            v-if="spriteSet"
            :set="spriteSet"
            slug="wailord"
            :box="isWide ? 192 : 128"
            class="absolute"
            :style="at(...scenery.wailord[isWide ? 'wide' : 'narrow'])"
          />
          <p
            v-for="band in map.bands"
            :key="band.label"
            class="absolute -translate-y-1/2 pl-1.5 font-display text-[min(2rem,46px)] leading-none"
            :style="at(0, band.y)"
          >{{ band.label }}</p>

          <component
            :is="interactive ? 'button' : 'span'"
            v-for="{ place, isChosen, isDimmed, tooltip, number, numberStyle, icon, iconSize, lines, lineStyle, style } in tiles"
            :key="place.slug"
            :type="interactive ? 'button' : null"
            :aria-label="interactive ? place.label : null"
            :aria-pressed="interactive ? isChosen : null"
            :title="tooltip"
            class="place absolute flex flex-col items-center justify-center rounded-[5px]"
            :class="{ 'is-wide gap-0.75 rounded-[7px]': isWide, 'gap-0.5': !isWide, 'is-chosen': isChosen, 'cursor-pointer': interactive, 'opacity-40': isDimmed }"
            :style="style"
            @click="interactive && emit('select', place)"
          >
            <Icon v-if="icon && !number" :name="icon" :size="iconSize" />
            <span v-if="number" class="font-display leading-[0.85]" :style="numberStyle">{{ number }}</span>
            <span v-if="lines.length" class="font-display text-center leading-[0.92] whitespace-nowrap normal-case" :style="lineStyle">
              <span v-for="line in lines" :key="line" class="block">{{ line }}</span>
            </span>
            <Icon v-if="icon && number" :name="icon" :size="iconSize" />
          </component>
        </div>
      </div>
    </div>

    <div v-if="legend || $slots.beside" class="under mt-4.5 flex flex-wrap items-center justify-between gap-x-6.5 gap-y-4.5">
      <ul v-if="legend" :aria-label="t('map.legendTitle')" class="legend flex flex-wrap gap-x-4 gap-y-2.5 sm:gap-x-4.5">
        <li
          v-for="({ fill, ink, icon }, kind) in KINDS"
          :key="kind"
          class="flex items-center gap-1.75 text-sm leading-none font-semibold whitespace-nowrap sm:gap-2.25 sm:text-[0.96875rem]"
        >
          <span aria-hidden="true" class="grid size-6.5 place-items-center rounded-[5px] sm:size-8" :style="{ background: fill, color: ink }">
            <Icon v-if="icon" :name="icon" :size="18" />
            <span v-else class="font-display text-[1.0625rem] leading-none">101</span>
          </span>
          {{ t(`map.legend.${kind}`) }}
        </li>
      </ul>
      <slot name="beside" />
    </div>
  </div>
</template>

<style scoped>
/* The sea up to both edges of the window: against the padding of `wrap`. */
@media (width < 856px) {
  .is-open { margin-inline: -1rem; border-radius: 0; }
}
@media (48rem <= width < 856px) {
  .is-open { margin-inline: -1.5rem; }
}

/* One line where there is room for it, else four signs and three: never the last one alone. */
.under { container-type: inline-size; }
@container (width < 45.5rem) { .legend { max-width: 26.25rem; } }
@container (width < 20.75rem) {
  .legend { column-gap: 0.5rem; }
  .legend li { gap: 0.25rem; font-size: 0.8125rem; }
}
@container (width >= 76rem) { .legend { column-gap: 1.625rem; } }

/* A finger moves the map; a mouse needs the bar. */
.scroller { scrollbar-width: none; }
@media (pointer: fine) {
  .scroller { scrollbar-width: thin; scrollbar-color: rgb(255 255 255 / 0.5) transparent; }
}

.is-chosen { z-index: 1; box-shadow: 0 0 0 3px #fff; }
.is-chosen.is-wide { box-shadow: 0 0 0 4px #fff; }
.place:focus-visible { z-index: 2; }
.is-chosen:focus-visible { outline-offset: 6px; }
@media (hover: hover) {
  button.place:not(.is-chosen):hover { z-index: 1; box-shadow: 0 0 0 3px #fff; }
}
</style>
