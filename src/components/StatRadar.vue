<script setup>
// The six stats of up to three Pokémon as a figure: a line for each in the colour of its type and with a dash of its own, so
// that two of one type differ too, and its name at one of its corners. A picture of the bars next to it, so screen readers
// skip it, and its texts are in px like the lines.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { nameOf } from '../lib/names'
import { lineEm } from '../lib/titleSize'
import { STAT_ORDER } from '../lib/utils'

const props = defineProps({
  members: { type: Array, required: true }, // [{ row, stats: { hp, atk, … } }]
  max: { type: Number, required: true }, // the value of the outer ring; a higher one ends there too
  small: { type: Boolean, default: false }, // for a narrow place: larger texts and thinner lines
})

const { t } = useI18n()

// The colours of the types are made to lie under white letters. As lines on the dark panel they are lighter: the same hue in
// oklch, lightness 0.76, chroma ×1.6 up to 0.15 and to what a screen can show.
const LINE = {
  normal: '#aab1c1', fire: '#fd8f66', water: '#7db4fc', electric: '#d9aa1b', grass: '#71c971', ice: '#32c5e0',
  fighting: '#fe879a', poison: '#d492f3', ground: '#f69742', flying: '#95acfe', psychic: '#fc85ad', bug: '#9fc049',
  rock: '#d4ac2c', ghost: '#b69ffe', dragon: '#94adfe', dark: '#c3ac9a', steel: '#79bbd9',
}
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
  return { ...label, box: boxOf({ ...label, width: t(key).length * axis * 0.6, height: axis }) }
}))

const shapes = computed(() => props.members.map(({ row, stats }, i) => ({
  key: row.species,
  name: nameOf(row),
  color: LINE[row.types[0]],
  dash: DASHES[i],
  dots: STAT_ORDER.map((stat, axis) => at(axis, (size.value.radius * Math.min(props.max, stats[stat])) / props.max)),
})))

// ---- where the names stand ----
// Best at the corner where the Pokémon is furthest ahead of the others, outside of the figure (at the upper and the lower corner
// a name lies on the lines). All places of all names are
// tried together, because the first place of one may lie on that of another. No cost is below 0: `choose` stops early.
const GAP = 12

function placesOf(i) {
  const { stats } = props.members[i]
  const { name, width, height } = size.value
  const others = props.members.filter((_, k) => k !== i)
  const em = lineEm(shapes.value[i].name)
  return shapes.value[i].dots.flatMap(({ x, y }, axis) => {
    const value = stats[STAT_ORDER[axis]]
    const lead = value - Math.max(0, ...others.map((other) => other.stats[STAT_ORDER[axis]]))
    return ['start', 'end'].flatMap((anchor) => [1, 0.8].map((scale) => {
      const place = { x: x + (anchor === 'start' ? GAP : -GAP), y: y + name * scale * 0.32, anchor, size: name * scale }
      const box = boxOf({ ...place, width: em * name * scale, height: name * scale })
      const isInward = axis % 3 !== 0 && (axis < 3) !== (anchor === 'start')
      const covered = axes.value.reduce((sum, label) => sum + overlap(box, label.box), 0)
        + shapes.value.flatMap(({ dots }) => dots).filter((dot) => (
          dot.x > box.left - 4 && dot.x < box.right + 4 && dot.y > box.top && dot.y < box.bottom
        )).length * 40
      const outside = box.left < 0 || box.right > width || box.top < 0 || box.bottom > height
      return { ...place, box, cost: 255 - lead + covered + (isInward ? 60 : 0) + (axis % 3 === 0 ? 15 : 0) + (scale < 1 ? 25 : 0) + (outside ? 1e6 : 0) }
    }))
  }).sort((a, b) => a.cost - b.cost)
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
