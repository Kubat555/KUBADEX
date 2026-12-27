<script>
// Our own pixel drawings: a silhouette for every kind of cartridge and the red device for National. No logos, no box art.
// Rectangles [x, y, width, height] on a grid 32 units wide; every layer is painted over the ones before it.
// Compiled once here, not for every cartridge of the shelf.
const contacts = (y, height) => [6, 9, 12, 15, 18, 21, 24].map((x) => [x, y, 2, height])
const ARROW = [[14, 28, 4, 1], [15, 29, 2, 1]]

const DRAWINGS = {
  gb: {
    plastic: 'own',
    height: 32,
    label: [7, 10, 18, 16],
    edge: [[3, 0, 23, 1], [2, 1, 24, 31], [26, 3, 4, 29]],
    shell: [[3, 1, 22, 30], [25, 4, 4, 27]],
    detail: [[7, 2, 15, 1], [7, 4, 15, 1], [7, 6, 15, 1], ...ARROW],
  },
  gbc: {
    plastic: 'own',
    height: 32,
    label: [7, 9, 18, 17],
    edge: [[8, 0, 16, 1], [4, 1, 24, 1], [2, 2, 28, 30]],
    shell: [[8, 1, 16, 1], [4, 2, 24, 1], [3, 3, 26, 28]],
    detail: [[10, 3, 12, 1], [9, 4, 1, 1], [22, 4, 1, 1], [10, 5, 12, 1], ...ARROW],
  },
  gba: {
    plastic: 'own',
    height: 21,
    label: [6, 4, 20, 12],
    edge: [[3, 0, 26, 1], [1, 1, 30, 14], [3, 15, 26, 6]],
    shell: [[3, 1, 26, 1], [2, 2, 28, 12], [4, 14, 24, 6]],
    detail: [[9, 2, 14, 1], [7, 18, 2, 2], [11, 18, 2, 2], [15, 18, 2, 2], [19, 18, 2, 2], [23, 18, 2, 2]],
  },
  ds: {
    plastic: 'grey',
    height: 29,
    label: [6, 4, 20, 17],
    edge: [[4, 0, 24, 1], [3, 1, 26, 21], [3, 22, 25, 3], [3, 25, 26, 4]], // a notch on the right
    shell: [[4, 1, 24, 20], [4, 21, 23, 5], [4, 26, 24, 2]],
    detail: contacts(25, 3),
  },
  '3ds': {
    plastic: 'grey',
    height: 29,
    label: [6, 4, 20, 17],
    edge: [[4, 0, 24, 1], [3, 1, 26, 28], [29, 2, 2, 5]], // a tab on the right
    shell: [[4, 1, 24, 27], [28, 3, 2, 3]],
    detail: contacts(25, 3),
  },
  switch: {
    plastic: 'grey',
    height: 32,
    label: [7, 3, 18, 20],
    edge: [[6, 0, 20, 1], [5, 1, 22, 30], [6, 31, 20, 1]],
    shell: [[6, 1, 20, 30]],
    detail: [[9, 25, 14, 1], ...ARROW],
  },
  national: {
    plastic: 'device',
    height: 32,
    edge: [[4, 0, 24, 1], [3, 1, 26, 30], [4, 31, 24, 1]],
    shell: [[4, 1, 24, 30]],
    detail: [[4, 13, 24, 1], [6, 16, 20, 12]],
    screen: [[7, 17, 18, 10]],
    dots: [18, 21, 24].flatMap((y) => [9, 12, 15, 18, 21].map((x) => [x, y, 2, 2])), // a Pokédex with everybody in it
    lit: [[12, 21, 2, 2]],
    white: [[7, 3, 6, 8], [6, 4, 8, 6]],
    lens: [[8, 4, 4, 6], [7, 5, 6, 4]],
    shine: [[8, 5, 2, 2]],
    red: [[17, 4, 2, 2]],
    yellow: [[20, 4, 2, 2]],
    green: [[23, 4, 2, 2]],
  },
}

const pathOf = (rects) => rects.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join('')

/** Five steps in the lower right corner of a label. */
const stair = ([x, y, w, h]) => [1, 2, 3, 4, 5].map((step) => [x + w - step * 3, y + h - 6 + step, step * 3, 1])

const ART = Object.fromEntries(Object.entries(DRAWINGS).map(([kind, { plastic, height, label, ...layers }]) => {
  if (label) Object.assign(layers, { label: [label], stair: stair(label) })
  return [kind, { plastic, height, label, layers: Object.entries(layers).map(([fill, rects]) => [fill, pathOf(rects)]) }]
}))
</script>

<script setup>
// A cartridge in the colours of its game, with the short code of the game on the label; decoration, the name must be written
// next to it.
import { computed } from 'vue'
import { cartridge } from '../lib/cartridges'

const props = defineProps({
  game: { type: String, required: true },
  scale: { type: Number, default: 2 }, // CSS pixels per unit; at 2, 3 and 4 a pixel of the code is exactly one unit
})

const art = computed(() => ART[cartridge(props.game).platform ?? 'national'])
const code = computed(() => cartridge(props.game).short)

// The code stands in the corner opposite the stair. Centred, it would fall between the pixels of the drawing.
const px = (units) => `${units * props.scale}px`
const codeStyle = computed(() => {
  const [x, y] = art.value.label
  return { left: px(x + 2), top: px(y), fontSize: px(8), lineHeight: px(10) }
})
</script>

<template>
  <span aria-hidden="true" class="relative block shrink-0" :class="art.plastic" :data-game="game" :style="{ width: px(32), height: px(art.height) }">
    <svg class="block size-full" :viewBox="`0 0 32 ${art.height}`" shape-rendering="crispEdges">
      <path v-for="[fill, d] in art.layers" :key="fill" :class="fill" :d="d" />
    </svg>
    <span v-if="code" class="absolute font-display text-game-on" :style="codeStyle">{{ code }}</span>
  </span>
</template>

<style scoped>
/* the plastic: that of Generations I–III has the colour of the game, later ones are dark grey */
.own {
  --edge: color-mix(in srgb, var(--game-shell) 72%, white);
  --shell: color-mix(in srgb, var(--game-shell) 62%, var(--color-bg));
  --detail: color-mix(in srgb, var(--game-shell) 36%, var(--color-bg));
}
.grey {
  --edge: var(--color-line-strong);
  --shell: #2a3350;
  --detail: #151c30;
}
.device {
  --edge: color-mix(in srgb, var(--color-dexglow) 72%, white);
  --shell: var(--color-dex);
  --detail: color-mix(in srgb, var(--color-dex) 60%, var(--color-bg));
}
.edge { fill: var(--edge); }
.shell { fill: var(--shell); }
.detail { fill: var(--detail); }
.label { fill: var(--game-shell); }
.stair { fill: color-mix(in srgb, var(--game-shell) 76%, var(--color-bg)); }
.screen { fill: var(--color-bg); }
.dots { fill: var(--color-line2); }
.lens, .lit { fill: var(--color-lens); }
.white, .shine { fill: var(--color-ink); }
.red { fill: color-mix(in srgb, var(--color-dexglow) 60%, white); }
.yellow { fill: var(--color-type-electric); }
.green { fill: var(--color-type-grass); }
</style>
