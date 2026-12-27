// The sprite sets of the games (`spriteSet` of a cartridge): the slot of a sprite on the page and its scale in it.
import { ref } from 'vue'

// Pixel art keeps its sharp edges only if one of its pixels is a whole number of screen pixels: ×1.5 is 3 of them on a
// screen of density 2, but uneven on one of density 1. `scales`: below density 2, from density 2 on. The slot is the whole
// canvas of the set in that scale.
const PIXELS = {
  'red-blue': { canvas: 56, scales: [2, 2], hasShiny: false },
  yellow: { canvas: 56, scales: [2, 2], hasShiny: false },
  gold: { canvas: 56, scales: [2, 2] },
  silver: { canvas: 56, scales: [2, 2] },
  crystal: { canvas: 56, scales: [2, 2] },
  'ruby-sapphire': { canvas: 64, scales: [2, 2] },
  emerald: { canvas: 64, scales: [2, 2] },
  'firered-leafgreen': { canvas: 64, scales: [2, 2] },
  'diamond-pearl': { canvas: 80, scales: [2, 1.5] },
  platinum: { canvas: 80, scales: [2, 1.5] },
  'heartgold-soulsilver': { canvas: 80, scales: [2, 1.5] },
  'black-white': { canvas: 96, scales: [1, 1.5] },
}

// Pictures of 3D models have no pixels to keep: they fill the slot, enlarged ×1.5 at most.
const RENDERS = {
  'x-y': { width: 144, height: 128 },
  'omega-ruby-alpha-sapphire': { width: 144, height: 128 },
  home: { width: 128, height: 128 },
}
const MAX_RENDER_SCALE = 1.5

// The zoom of the page changes the density, and a zoom is a resize.
const isDense = () => window.devicePixelRatio >= 2
const dense = ref(isDense())
window.addEventListener('resize', () => { dense.value = isDense() })

/**
 * How a set is drawn now: `width` and `height` of the slot in CSS px, `scaleOf(w, h)` for a frame of that size,
 * `isPixelArt`, `hasShiny`. Reactive: the slot of Generation IV and V sets changes with the density of the screen.
 */
export function spriteSlot(set) {
  const pixels = PIXELS[set]
  if (!pixels) {
    const { width, height } = RENDERS[set]
    const scaleOf = (w, h) => Math.min(MAX_RENDER_SCALE, width / w, height / h)
    return { width, height, scaleOf, isPixelArt: false, hasShiny: true }
  }
  const { canvas, scales, hasShiny = true } = pixels
  const scale = scales[dense.value ? 1 : 0]
  return { width: canvas * scale, height: canvas * scale, scaleOf: () => scale, isPixelArt: true, hasShiny }
}
