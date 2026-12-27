<script setup>
// The chosen move: its name as wide as the block, what it does, its numbers, and under it everybody who learns it, by the way
// of learning. Up to nine of them are large tiles, more are a wall of small ones.
import { computed, nextTick, onScopeDispose, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMedia } from '../composables/useMedia'
import { cartridge } from '../lib/cartridges'
import { CLASS_STYLE } from '../lib/moveClass'
import { nameOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { lineEm } from '../lib/titleSize'
import GameSprite from './ui/GameSprite.vue'
import snorlax from '../assets/shell/snorlax.webp'

const props = defineProps({
  game: { type: String, required: true },
  move: { type: Object, required: true }, // of loadMoves()
  /** `[{ id, mons: [{ id, levels?, row }] }]`: `id` is a key of `moves.by`, `row` one of speciesCards() */
  groups: { type: Array, required: true },
  total: { type: Number, required: true }, // learners; who learns it in two ways counts once
})

const { t } = useI18n()
const set = computed(() => cartridge(props.game).spriteSet)

// in px, like the columns of the page that this lies in
const isPhone = useMedia('(max-width: 639px)')
const isDesktop = useMedia('(min-width: 1024px)')
const isWide = useMedia('(min-width: 1280px)')
const isFull = useMedia('(min-width: 1440px)')

const numbers = computed(() => {
  const { power, accuracy, pp } = props.move
  return [
    [t('moves.power'), power],
    [t('moves.accuracy'), accuracy],
    [t('moves.pp'), pp],
    [t('moves.learnersTitle'), props.total],
  ]
})

// ---- the blocks ----
// Large tiles for up to nine, a wall of small ones for more; on a phone a wall longer than ten lines ends there until the visitor
// asks for all of it.
const LARGE = 9
const PHONE = 38
// how many columns a block may have: the most that a sprite at ×2 (large) or ×1 (wall) has room for, then fewer
const largeCols = computed(() => (isFull.value ? [5, 4, 3, 2] : isWide.value ? [4, 3, 2] : isDesktop.value ? [3, 2] : [2]))
const wallCols = computed(() => (isPhone.value ? [4, 3] : isFull.value ? [9, 8, 7, 6] : isWide.value ? [7, 6, 5] : isDesktop.value ? [5, 4] : [3]))

// how many places stay free in the last line
const freeIn = (places, cols) => (cols - (places % cols)) % cols

/**
 * Columns for `n` tiles, and how many of them the plate with the number takes, so that no line has a gap: one of `plates`, at
 * most about half of a line, or a flat line of its own. Where nothing fits, or only with many more lines, the last `wide` tiles
 * take two places each.
 */
function layout(n, columns, plates) {
  let best = null
  for (const cols of columns) {
    for (const plate of [...plates.filter((p) => p <= (cols + 1) / 2), cols]) {
      const isLine = plate === cols
      const wide = freeIn(n + plate, cols)
      const lines = Math.ceil((n + (isLine ? 0 : plate)) / cols)
      // a line more, a wider plate, a wide tile: each is a loss, the last one the largest
      const cost = lines + (isLine ? 0.5 : plate - plates[0]) + 4 * wide
      if (!best || cost < best.cost) best = { cols, plate, isLine, wide, cost }
    }
  }
  return best
}

const blocks = computed(() => props.groups.map(({ id, mons }) => {
  const n = mons.length
  const block = { id, mons, text: t(`moves.by.${id}`, { n, tm: props.move.machine }, n) }
  if (n <= LARGE) return { ...block, ...layout(n, largeCols.value, [1]) }
  // ten full lines now, and nothing in them moves when the others come
  if (isPhone.value && n > PHONE) return { ...block, isWall: true, cols: 4, plate: 2, wide: freeIn(n + 2, 4) }
  return { ...block, isWall: true, ...layout(n, wallCols.value, [2, 3, 4]) }
}))

// ---- the wall ----
// A wall of 372 is too much work for the answer to one click: as many tiles as can be on the first screen are there at once, the
// others come with the next frames.
const FIRST = 18
const STEP = 60
const isOpen = ref({}) // id of a group → the visitor wants all of it
const drawn = ref(FIRST)
let frame = 0
function drawMore() {
  cancelAnimationFrame(frame)
  if (drawn.value >= props.total) return
  // the first callback still runs before what is there now has been painted
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      drawn.value += STEP
      drawMore()
    })
  })
}
watch(() => props.move, () => {
  isOpen.value = {}
  drawn.value = FIRST
  drawMore()
}, { immediate: true })
onScopeDispose(() => cancelAnimationFrame(frame))

const isCut = ({ id, mons }) => isPhone.value && !isOpen.value[id] && mons.length > PHONE
const wallOf = (block) => block.mons.slice(0, isCut(block) ? Math.min(PHONE, drawn.value) : drawn.value)
async function openAll({ id }, { currentTarget: button }) {
  const wall = button.parentElement
  drawn.value = STEP // more than PHONE: nothing goes away
  isOpen.value = { ...isOpen.value, [id]: true }
  drawMore()
  await nextTick() // the button is gone: the keyboard goes on at the first new tile
  wall.querySelectorAll('a')[PHONE]?.focus({ preventScroll: true })
}
</script>

<template>
  <div class="@container flex flex-col gap-3">
    <section
      class="poster on-tile flex flex-col rounded-[10px]"
      :style="{ '--tile': `var(--color-type-${move.type})` }"
    >
      <div class="flex items-baseline justify-between gap-3 text-[0.9375rem] font-bold @min-[36rem]:text-lg">
        <p>{{ t('moves.kind', { type: t(`types.${move.type}`), class: t(CLASS_STYLE[move.class].key).toLowerCase() }) }}</p>
        <p v-if="move.machine" class="font-display text-[2rem] leading-[0.8] @min-[36rem]:text-[2.75rem]">{{ move.machine }}</p>
      </div>
      <div class="@container">
        <h2
          class="title-fit font-display leading-[0.8] whitespace-nowrap @min-[36rem]:-ml-1 [--max:clamp(4.2rem,21cqi,9.125rem)]"
          :style="{ '--em': lineEm(move.label) }"
        >{{ move.label }}</h2>
      </div>
      <p class="text-base leading-[1.4] font-medium text-pretty @min-[36rem]:text-xl">{{ move.effect }}</p>
      <dl class="numbers grid justify-between gap-y-4">
        <div v-for="[label, value] in numbers" :key="label" class="flex flex-col-reverse justify-end gap-1 @min-[36rem]:gap-1.5">
          <dt class="text-sm font-semibold @min-[36rem]:text-base">{{ label }}</dt>
          <dd class="font-display text-[clamp(3.75rem,13.7cqi,6.5rem)] leading-[0.8]">{{ value ?? '–' }}</dd>
        </div>
      </dl>
    </section>

    <template v-for="block in blocks" :key="block.id">
      <div
        v-if="block.isWall"
        class="wall grid"
        :style="{ '--cols': block.cols }"
      >
        <!-- over two places the number stands over the text, in a wider plate beside it -->
        <h3
          class="flex min-w-0 rounded-lg bg-control px-3.25 leading-tight font-semibold"
          :class="block.plate > 2 ? 'items-center gap-3 py-3 text-sm min-[640px]:text-base' : 'flex-col justify-between gap-1.5 pt-2.75 pb-2.5 text-sm min-[640px]:text-[0.9375rem]'"
          :style="{ gridColumn: `span ${block.plate}` }"
        >
          <span class="font-display text-[3.125rem] text-accent" :class="block.plate > 2 ? 'leading-[0.72]' : 'leading-[0.8]'">{{ block.mons.length }}</span>
          {{ block.text }}
        </h3>
        <RouterLink
          v-for="(mon, i) in wallOf(block)" :key="mon.id"
          :to="pokemonPath(game, mon.row)"
          class="lift flex scroll-my-2 min-w-0 flex-col items-center overflow-hidden rounded-[7px] bg-(--tile) pb-1.75 text-white"
          :class="{ 'col-span-2': i >= block.mons.length - block.wide }"
          :style="{ '--tile': `var(--color-type-${mon.row.types[0]})` }"
        >
          <GameSprite :set="set" :slug="mon.row.slug" :box="64" />
          <span
            class="font-display text-[min(1.0625rem,var(--name)/var(--em))] leading-[0.9375rem] whitespace-nowrap"
            :style="{ '--em': lineEm(nameOf(mon.row)) }"
          >{{ nameOf(mon.row) }}</span>
          <span v-if="mon.levels" class="mt-0.75 text-xs leading-none font-semibold whitespace-nowrap">{{ t('moves.lv', { n: mon.levels.join(', ') }) }}</span>
        </RouterLink>
        <button
          v-if="isCut(block)"
          type="button"
          class="press col-span-full mt-1.5 scroll-my-2 h-13 cursor-pointer rounded-lg bg-accent text-[1.0625rem] font-bold text-on-light"
          @click="openAll(block, $event)"
        >{{ t('moves.showAll', { n: block.mons.length }) }}</button>
      </div>

      <div v-else class="grid gap-2.5" :style="{ gridTemplateColumns: `repeat(${block.cols}, minmax(0, 1fr))` }">
        <!-- a line of its own, or a tile as high as the others -->
        <h3
          class="flex min-w-0 rounded-lg bg-control font-semibold"
          :class="block.isLine ? 'items-center gap-3 px-3.25 py-3 text-sm min-[640px]:text-base' : 'flex-col justify-between gap-2 px-3.5 pt-4 pb-3.5 text-sm leading-tight min-[640px]:text-[0.9375rem]'"
          :style="{ gridColumn: `span ${block.plate}` }"
        >
          <span class="font-display leading-[0.72] text-accent" :class="block.isLine ? 'text-[3.125rem]' : 'text-[9.375rem]'">{{ block.mons.length }}</span>
          {{ block.text }}
        </h3>
        <RouterLink
          v-for="mon in block.mons" :key="mon.id"
          :to="pokemonPath(game, mon.row)"
          class="lift flex scroll-my-2 min-w-0 flex-col items-center overflow-hidden rounded-lg bg-(--tile) pt-1 text-white"
          :style="{ '--tile': `var(--color-type-${mon.row.types[0]})` }"
        >
          <GameSprite :set="set" :slug="mon.row.slug" :box="128" />
          <span class="flex w-full flex-1 flex-col gap-1.5 bg-black/26 px-3 pt-2 pb-3">
            <span class="@container block">
              <span class="title-fit block font-display leading-[0.88] whitespace-nowrap [--max:1.6875rem]" :style="{ '--em': lineEm(nameOf(mon.row)) }">{{ nameOf(mon.row) }}</span>
            </span>
            <span v-if="mon.levels" class="text-sm leading-[1.1] font-semibold">{{ t('moves.level', { n: mon.levels.join(', ') }) }}</span>
          </span>
        </RouterLink>
      </div>
    </template>

    <div v-if="!groups.length" class="flex flex-col items-center gap-4 rounded-lg bg-control px-4 py-8 text-center">
      <img :src="snorlax" alt="" width="128" height="128" class="pixelated" />
      <p class="font-semibold">{{ t('moves.nobody', { game: cartridge(game).name }) }}</p>
    </div>
  </div>
</template>

<style scoped>
.poster {
  gap: 0.875rem; padding-inline: 1rem; padding-top: 1.125rem; padding-bottom: 1.25rem;
  @container (width >= 36rem) { gap: 1.25rem; padding-inline: 1.875rem; padding-top: 1.625rem; padding-bottom: 1.875rem; }
}
.numbers {
  grid-template-columns: repeat(2, auto); column-gap: 1.5rem; padding-top: 0.375rem;
  @container (width >= 19.5rem) { grid-template-columns: repeat(4, auto); column-gap: 0.75rem; }
  @container (width >= 36rem) { padding-top: 0.5rem; }
}
.wall {
  --gap: 6px;
  --name: calc((100cqi + var(--gap)) / var(--cols) - var(--gap) - 8px);
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: var(--gap);
  @media (width >= 640px) { --gap: 7px; }
}
</style>
