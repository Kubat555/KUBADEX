<script>
// The colours of the types are made to lie under white letters. As lines on the dark panel they are lighter: the same hue in
// oklch, lightness 0.76, chroma ×1.6 up to 0.15 and to what a screen can show.
const LINE = {
  normal: '#aab1c1', fire: '#fd8f66', water: '#7db4fc', electric: '#d9aa1b', grass: '#71c971', ice: '#32c5e0',
  fighting: '#fe879a', poison: '#d492f3', ground: '#f69742', flying: '#95acfe', psychic: '#fc85ad', bug: '#9fc049',
  rock: '#d4ac2c', ghost: '#b69ffe', dragon: '#94adfe', dark: '#c3ac9a', steel: '#79bbd9',
  white: '#fff', yellow: 'var(--color-accent)',
}
// as lines these cannot be told apart (less than 0.06 in oklab, yellow by its hue)
const ALIKE = [
  ['water', 'flying', 'dragon'], ['flying', 'dragon', 'ghost'], ['poison', 'ghost'], ['fighting', 'psychic'], ['fire', 'ground'],
  ['electric', 'rock', 'yellow'], ['grass', 'bug'], ['ice', 'steel'], ['normal', 'dark'],
]
const FREE = ['white', 'yellow', 'water'] // with two colours taken one of them is always left

/**
 * The colour of each of up to three Pokémon, a key of LINE, no two alike: that of its first type, of the second one if an other
 * has the first already, else white or yellow.
 */
export function tonesOf(rows) {
  const tones = []
  const isFree = (tone) => tone && !tones.some((taken) => taken === tone || ALIKE.some((group) => group.includes(tone) && group.includes(taken)))
  rows.forEach(({ types }, i) => { if (isFree(types[0])) tones[i] = types[0] })
  rows.forEach(({ types }, i) => { tones[i] ??= [types[1], ...FREE].find(isFree) })
  return tones
}
</script>

<script setup>
// The six stats of up to three Pokémon as a figure: a line for each in a colour and with a dash of its own, and its name where
// it is ahead of the others. A picture of the bars next to it, so screen readers skip it, and its texts are in px like the lines.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { nameOf } from '../lib/names'
import { lineEm } from '../lib/titleSize'
import { STAT_ORDER } from '../lib/utils'

const props = defineProps({
  members: { type: Array, required: true }, // [{ row, stats: { hp, atk, … }, tone }], `tone` of tonesOf()
  max: { type: Number, required: true }, // the value of the outer ring; a higher one ends there too
  small: { type: Boolean, default: false }, // for a narrow place: larger texts and thinner lines
})

const { t } = useI18n()

const DASHES = [null, '15 8', '1 9'] // by place: a whole line, dashes, dots
const RINGS = [1, 0.75, 0.5, 0.25]

const size = computed(() => (props.small
  ? { width: 326, height: 314, radius: 130, name: 18.5, axis: 13.5, line: 3, dot: 4, widest: 440 }
  : { width: 548, height: 526, radius: 236, name: 28, axis: 17, line: 4, dot: 5.5, widest: 548 }))

const LABELS = STAT_ORDER.map((stat) => `stats.${stat}`)
/** The point on the axis `i`, `r` px from the middle; the first axis goes up, the others follow clockwise. */
function at(i, r) {
  const { width, height } = size.value
  const angle = (Math.PI * 2 * i) / STAT_ORDER.length - Math.PI / 2
  return { x: width / 2 + Math.cos(angle) * r, y: height / 2 + Math.sin(angle) * r }
}
const points = (list) => list.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
const ring = (share) => points(STAT_ORDER.map((_, i) => at(i, size.value.radius * share)))

// The box of a text: `x` is its middle, start or end, `y` its base line.
function boxOf({ x, y, anchor, width, height }) {
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2
  return { left, right: left + width, top: y - height * 0.8, bottom: y + height * 0.1 }
}
const overlap = (a, b) => (
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
)

// The names of the stats stand over the upper corners and under the lower ones: the figure can use the whole width.
const axes = computed(() => LABELS.map((key, i) => {
  const { radius, axis } = size.value
  const { x, y } = at(i, radius)
  const side = Math.sign(Math.round(x - size.value.width / 2))
  const label = {
    text: t(key),
    x: x - side * axis * 0.5,
    y: y + (i === 0 || i === 1 || i === 5 ? -axis * 0.62 : axis * 1.35),
    anchor: i % 3 === 0 ? 'middle' : i < 3 ? 'start' : 'end',
  }
  const box = boxOf({ ...label, width: t(key).length * axis * 0.6, height: axis })
  return { ...label, room: { left: box.left - 3, right: box.right + 3, top: box.top - 3, bottom: box.bottom + 3 } }
}))

const shapes = computed(() => props.members.map(({ row, stats, tone }, i) => ({
  key: row.species,
  name: nameOf(row),
  color: LINE[tone],
  dash: DASHES[i],
  dots: STAT_ORDER.map((stat, axis) => at(axis, (size.value.radius * Math.min(props.max, stats[stat])) / props.max)),
})))

// ---- where the names stand ----
// At a corner where the Pokémon is clearly ahead of all others, outside of the figure: there nobody takes the name for that of
// another one. Who has no such corner, or no room beside it, stands in a corner of the picture next to a piece of its line. All
// places of all names are tried together, because the first place of one may lie on that of another. No cost is below 0:
// `choose` stops early.
const GAP = 12
const LEAD = 5 // points; with less the two dots are one
const SAMPLE = 38 // two dashes

function placesOf(i) {
  const { stats } = props.members[i]
  const { name, width, height } = size.value
  const valueOf = (from, axis) => Math.min(props.max, from[STAT_ORDER[axis]])
  const others = props.members.filter((_, k) => k !== i)
  const em = lineEm(shapes.value[i].name)
  const boxAt = (place) => boxOf({ ...place, width: em * place.size, height: place.size })
  const beside = shapes.value[i].dots.flatMap(({ x, y }, axis) => {
    const lead = valueOf(stats, axis) - Math.max(0, ...others.map((other) => valueOf(other.stats, axis)))
    if (lead < LEAD) return []
    const away = axis < 2 || axis === 5 ? 0.3 : -0.3 // from the name of the stat, which stands above or below
    return (axis % 3 === 0 ? ['start', 'end'] : [axis < 3 ? 'start' : 'end']).flatMap((anchor) => [[1, 0], [1, away], [0.8, 0]].map(([scale, shift]) => {
      const place = { x: x + (anchor === 'start' ? GAP : -GAP), y: y + name * (scale * 0.32 + shift), anchor, size: name * scale }
      const box = boxAt(place)
      const covered = axes.value.reduce((sum, label) => sum + overlap(box, label.room), 0)
        + shapes.value.flatMap(({ dots }) => dots).filter((dot) => (
          dot.x > box.left - 4 && dot.x < box.right + 4 && dot.y > box.top && dot.y < box.bottom
        )).length * 40
      const outside = box.left < 0 || box.right > width || box.top < 0 || box.bottom > height
      return { ...place, box, cost: 255 - lead + covered + (axis % 3 === 0 ? 15 : 0) + (shift ? 5 : 0) + (scale < 1 ? 25 : 0) + (outside ? 1e6 : 0) }
    }))
  })
  const inCorner = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([right, bottom], k) => {
    const place = {
      x: right ? width - SAMPLE - 8 : SAMPLE + 8,
      y: bottom ? height - name * 0.2 : name * 0.9,
      anchor: right ? 'end' : 'start',
      size: name,
    }
    const box = boxAt(place)
    return { ...place, sample: { x: right ? width - SAMPLE : 0, y: place.y - name * 0.32 }, box, cost: 275 + k }
  })
  return [...beside, ...inCorner].sort((a, b) => a.cost - b.cost)
}

const names = computed(() => {
  const all = props.members.map((_, i) => placesOf(i))
  let best = { cost: Infinity, places: [] }
  const choose = (places, cost) => {
    if (cost >= best.cost) return
    if (places.length === all.length) {
      best = { cost, places }
      return
    }
    for (const place of all[places.length]) {
      const clash = places.reduce((sum, other) => sum + overlap(place.box, other.box), 0)
      choose([...places, place], cost + place.cost + clash * 100)
    }
  }
  choose([], 0)
  return best.places
})
</script>

<template>
  <svg :viewBox="`0 0 ${size.width} ${size.height}`" aria-hidden="true" class="mx-auto block h-auto w-full" :style="{ maxWidth: `${size.widest}px` }">
    <g fill="none" stroke="color-mix(in srgb, var(--line), var(--bar) 25%)" stroke-width="1.5">
      <polygon v-for="share in RINGS" :key="share" :points="ring(share)" />
      <path v-for="(_, i) in STAT_ORDER" :key="i" :d="`M${points([at(0, 0)])} L${points([at(i, size.radius)])}`" />
    </g>
    <g v-for="(shape, i) in shapes" :key="shape.key" :fill="shape.color">
      <polygon
        :points="points(shape.dots)"
        fill-opacity="0.13"
        :stroke="shape.color"
        :stroke-width="size.line + (i === 2 ? 1 : 0)"
        stroke-linejoin="round"
        :stroke-linecap="i === 2 ? 'round' : 'butt'"
        :stroke-dasharray="shape.dash"
      />
      <circle v-for="({ x, y }, k) in shape.dots" :key="k" :cx="x" :cy="y" :r="size.dot" />
    </g>
    <template v-for="(place, i) in names" :key="shapes[i].key">
      <line
        v-if="place.sample"
        :x1="place.sample.x" :x2="place.sample.x + SAMPLE" :y1="place.sample.y" :y2="place.sample.y"
        :stroke="shapes[i].color" :stroke-width="size.line + (i === 2 ? 1 : 0)" :stroke-linecap="i === 2 ? 'round' : 'butt'" :stroke-dasharray="shapes[i].dash"
      />
    </template>
    <!-- the texts have an edge in the colour of the panel: lines may run behind them -->
    <g stroke="var(--panel)" stroke-width="6" stroke-linejoin="round" paint-order="stroke">
      <text
        v-for="({ text, x, y, anchor }, i) in axes" :key="i"
        :x="x" :y="y" :text-anchor="anchor" fill="#fff" class="font-semibold" :font-size="size.axis"
      >{{ text }}</text>
      <text
        v-for="(place, i) in names" :key="shapes[i].key"
        :x="place.x" :y="place.y" :text-anchor="place.anchor" :fill="shapes[i].color" class="font-display" :font-size="place.size"
      >{{ shapes[i].name }}</text>
    </g>
  </svg>
</template>
