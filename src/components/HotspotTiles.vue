<script setup>
// The Pokémon that make a place good for EV training: one to five tiles in the colour of their type, always a full rectangle.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { nameOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { lineEm } from '../lib/titleSize'
import GameSprite from './ui/GameSprite.vue'

const props = defineProps({
  mons: { type: Array, required: true }, // [{ row, yield, chance }], the best one first
  game: { type: String, required: true },
  spriteSet: { type: String, required: true },
  /** which card: `first`, `second`, `third` or `other` */
  card: { type: String, required: true },
  /** `phone`, `middle` = two cards in a line, `wide` = three */
  screen: { type: String, required: true },
  room: { type: Number, required: true }, // px, the width of all tiles together
  /** another card in this line has several Pokémon and is higher */
  isTall: { type: Boolean, default: false },
})

const { t } = useI18n()

// A tile: the scale of the sprite, px of the name and of the numbers, the least height, and where the words stand: `under` the
// sprite, `beside` it in the middle of the tile, `after` it at the left, or name and numbers at the two `ends`.
const tile = (scale, name, text, height, words = 'under') => ({ scale, name, text, height, words })
/** `{ columns, tiles }` of lines of tiles, each line as wide as the card. */
const grid = (...rows) => {
  const columns = rows.map((row) => row.length).reduce((a, b) => (a % b === 0 ? a : a * b), 1)
  return { columns, tiles: rows.flatMap((row) => row.map((one) => ({ ...one, span: columns / row.length }))) }
}
const times = (n, one) => Array(n).fill(one)
/** A large tile on the left, two small ones one under the other. */
const oneAndTwo = (large, small) => ({ columns: 2, tiles: [{ ...large, rows: 2 }, small, small] })

// n small tiles side by side on a phone. 320px are too few for words beside a sprite in half of the width.
const SMALL_ON_PHONE = { 1: tile(1, 30, 16, 76, 'ends'), 2: tile(1, 25, 13.5, 76, 'after'), 3: tile(1, 22, 14, 122) }
const SMALL_ON_NARROW = { 1: tile(1, 30, 15, 76, 'beside'), 2: tile(1, 25, 13.5, 116), 3: tile(1, 21, 13, 112) }

/** The first three cards show one or two large tiles and the others small below them; the rest has small ones only. */
function onPhone(n, card, room) {
  const isNarrow = room < 290
  const little = isNarrow ? SMALL_ON_NARROW : SMALL_ON_PHONE
  if (card === 'other') return n < 4 ? grid(times(n, little[n])) : grid(times(2, little[2]), times(n - 2, little[n - 2]))
  if (n === 1 && card === 'first') return grid([isNarrow ? tile(3, 42, 16, 250) : tile(3, 42, 16, 196, 'beside')])
  if (n === 1) return alone.usual
  const pair = times(2, card === 'first' ? tile(2, 32, 15, 190) : tile(2, 30, 14.5, 176))
  return n === 2 ? grid(pair) : grid(pair, times(n - 2, little[n - 2]))
}

const alone = {
  huge: grid([tile(4, 74, 23, 264, 'beside')]),
  large: grid([tile(3, 74, 20, 204, 'beside')]),
  high: grid([tile(3, 46, 17, 264)]),
  tall: grid([tile(3, 44, 17, 192, 'beside')]),
  usual: grid([tile(2, 46, 17, 128, 'beside')]),
}
const after = tile(2, 46, 17, 128, 'after')
const small = tile(1, 28, 14.5, 122)
const flat = tile(1, 24, 13.5, 80, 'after')
/** The card at the right end that is as high as the second one. */
const COLUMN = [
  alone.high,
  grid([after], [after]),
  grid([after], [small, small]),
  grid([small, small], [small, small]),
  grid([tile(1, 36, 15, 80, 'beside')], [flat, flat], [flat, flat]),
]
const CARD = [
  alone.usual,
  grid(times(2, tile(2, 32, 15.5, 192))),
  oneAndTwo(tile(2, 32, 15.5, 192), tile(1, 28, 14.5, 91, 'beside')),
  grid(times(2, tile(1, 26, 14, 91, 'after')), times(2, tile(1, 26, 14, 91, 'after'))),
  grid(times(2, flat), times(3, tile(1, 21, 13, 106))),
]

const layout = computed(() => {
  const { card, screen, isTall, room, mons: { length: n } } = props
  const each = (room - (n - 1) * 10) / n // the width of a tile if all stand in one line
  if (screen === 'phone') return onPhone(n, card, room)
  if (card === 'first') {
    if (n === 1 && room > 450) return alone.huge
    if (n > 3 || each < 128) return COLUMN[n - 1]
    return grid(times(n, each < 196 ? tile(2, 34, 15.5, 264) : tile(3, 46, 18, 264)))
  }
  if (card === 'second') {
    if (n === 1) return alone.large
    if (n === 2 && each > 340) return grid(times(2, tile(3, 44, 17, 204, 'beside')))
    return grid(times(n, each < 196 ? tile(2, 32, 15.5, 204) : tile(3, 40, 17, 264)))
  }
  if (card === 'third') return COLUMN[n - 1]
  if (n === 1 && isTall) return room < 380 ? grid([tile(2, 46, 17, 192, 'beside')]) : alone.tall
  return CARD[n - 1]
})

// px of the game that a sprite stands too high in its frame
const HIGH = { luvdisc: 9 }

// Large tiles one under the other: their sprites stand a little in, so that the words are not all at the left. Less in a narrow
// card, there the words need the width.
const inset = (scale) => (scale > 1 ? Math.max(0, Math.min(36, Math.round((props.room - 260) / 2))) : 0)

const styleOf = ({ scale, name, text, height, words, span = 1, rows = 1 }, row) => ({
  '--tile': `var(--color-type-${row.types[0]})`,
  '--max': `${name / 16}rem`,
  '--text': `${text / 16}rem`,
  '--em': lineEm(nameOf(row)),
  // What the words share the width with: the sprite, the gap, on `ends` the numbers, and as much free at the right as the sprite
  // stands in at the left. The padding of the tile does not count: 100cqi is the width inside it.
  '--taken': words === 'under' ? '12px' : `${scale * 64 + (words === 'beside' ? 10 : 8) + (words === 'ends' ? 126 : words === 'after' ? inset(scale) : 0)}px`,
  '--inset': `${inset(scale)}px`,
  minHeight: `${height}px`,
  gridColumn: `span ${span}`,
  gridRow: `span ${rows}`,
})
</script>

<template>
  <div class="grid gap-2 sm:gap-2.5" :style="{ gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))` }">
    <RouterLink
      v-for="({ row, yield: gain, chance }, i) in mons"
      :key="row.id"
      :to="pokemonPath(game, row)"
      class="press on-tile @container flex min-w-0 overflow-hidden rounded-lg"
      :class="`is-${layout.tiles[i].words}`"
      :style="styleOf(layout.tiles[i], row)"
    >
      <!-- GameSprite goes up to ×3 -->
      <span v-if="layout.tiles[i].scale === 4" class="grid size-64 shrink-0 place-items-center">
        <GameSprite :set="spriteSet" :slug="row.slug" :box="128" class="scale-200" />
      </span>
      <GameSprite
        v-else
        :set="spriteSet"
        :slug="row.slug"
        :box="layout.tiles[i].scale * 64"
        class="relative"
        :style="{ top: `${(HIGH[row.slug] ?? 0) * layout.tiles[i].scale}px` }"
      />
      <span class="words flex min-w-0">
        <span class="name font-display leading-[0.88] whitespace-nowrap">{{ nameOf(row) }}</span>
        <span class="numbers flex gap-2 leading-tight font-semibold whitespace-nowrap">
          <span>{{ t('ev.gain', { n: gain }) }}</span><span>{{ t('map.chance', { n: chance }) }}</span>
        </span>
      </span>
    </RouterLink>
  </div>
</template>

<style scoped>
.name { font-size: min(var(--max), (100cqi - var(--taken)) / var(--em)); }
/* "+2 EV 100%" is at most 5.5em wide */
.numbers { font-size: min(var(--text), (100cqi - var(--taken)) / 5.5); }
.words { flex-direction: column; gap: 0.375rem; }

.is-under { flex-direction: column; align-items: center; justify-content: center; padding-bottom: 14px; }
.is-under .words { align-items: center; }

:is(.is-beside, .is-after, .is-ends) { align-items: center; }
.is-beside { justify-content: center; gap: 8px; padding-right: 14px; }
.is-after { gap: 6px; padding: 0 8px 0 var(--inset); }
.is-ends { gap: 6px; padding-right: 14px; }
.is-ends .numbers { font-size: min(var(--text), 126px / 5.5); }
.is-ends .words { flex: 1; flex-direction: row; align-items: center; justify-content: space-between; }
</style>
