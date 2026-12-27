// Where the drawing of a sprite is on its canvas, and how it stands in a tile: as large as it can be and in the middle. From
// Generation III on every sprite of a set has the same canvas, but Clefairy takes 40 pixels of 80 and Charizard nearly all of
// them: by the canvas alone a small Pokémon would be a small spot in the tile.
import { loadFrames } from './api'
import { spriteFit, spriteSlot } from './spriteSets'

const MEDIA = `${import.meta.env.BASE_URL}media/v2/`
const cache = new Map() // "set slug" → promise

/**
 * A promise of the drawing, the area that is not transparent: `width` and `height`, `x` and `y` = how far its middle is from
 * that of the picture, all in pixels of the set (HOME: of its slot). Null if the set has no such sprite or a file does not
 * load. The file is the one that GameSprite shows, so nothing is loaded twice.
 */
export function drawingOf(set, slug) {
  const key = `${set} ${slug}`
  if (!cache.has(key)) {
    cache.set(key, measure(set, slug).catch(() => {
      cache.delete(key) // the next page asks again
      return null
    }))
  }
  return cache.get(key)
}

async function measure(set, slug) {
  const image = new Image()
  if (set === 'home') {
    image.src = `${MEDIA}home/${slug}.avif`
    await image.decode()
    const slot = spriteSlot(set).width
    return boundsOf(image, [0, 0, slot, slot], image.naturalWidth / slot)
  }
  const { files, frames } = await loadFrames(set)
  if (!frames[slug]) return null
  const [file, ...frame] = frames[slug]
  image.src = MEDIA + files[file][0]
  await image.decode()
  return boundsOf(image, frame, 1)
}

/** `density`: pixels of the file for one of the set. */
function boundsOf(image, [x, y, width, height], density) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.drawImage(image, x * density, y * density, width * density, height * density, 0, 0, width, height)
  const { data } = context.getImageData(0, 0, width, height)
  let [left, right, top, bottom] = [width, -1, height, -1]
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 16) continue
    const pixel = (i - 3) / 4
    const column = pixel % width
    const row = (pixel - column) / width
    left = Math.min(left, column)
    right = Math.max(right, column)
    top = Math.min(top, row)
    bottom = Math.max(bottom, row)
  }
  if (right < 0) return null
  return {
    width: right - left + 1,
    height: bottom - top + 1,
    x: (left + right + 1 - width) / 2,
    y: (top + bottom + 1 - height) / 2,
  }
}

/** Whether pixel art with this drawing fits in a tile `scale` times as large, in whole pixels of the screen. */
function fits(set, drawing, tile, scale) {
  const canvas = spriteFit(set, 1).width
  const isWhole = spriteFit(set, canvas * scale).scale === scale // ×1.5 is not on every screen
  return isWhole && drawing.width * scale <= tile.width && drawing.height * scale <= tile.height
}

/**
 * Props for a GameSprite in the middle of a tile `{ width, height }`: `box`, and as `style` the way from the middle of the
 * canvas to that of the drawing. Pixel art is enlarged `largest` times at most. The empty edges of the canvas may reach over
 * the neighbours, so the sprite must not catch the mouse: its classes are `pointer-events-none items-center!`. Reactive, like
 * `spriteFit`.
 */
export function placeIn(tile, set, drawing, largest = 3) {
  let box = Math.min(tile.width, tile.height)
  let { scale } = spriteFit(set, box)
  if (drawing && spriteSlot(set).isPixelArt) {
    scale = [3, 2, 1.5].find((k) => k <= largest && fits(set, drawing, tile, k)) ?? 1
    box = spriteFit(set, 1).width * scale
  }
  const [x, y] = drawing ? [drawing.x, drawing.y].map((way) => Math.round(-way * scale)) : [0, 0]
  return { box, style: { translate: `${x}px ${y}px` } }
}

/** Whether all pixel art of `[{ set, drawing }]` can be ×3 in such a tile. */
export const allFitTriple = (sprites, tile) => sprites.every(({ set, drawing }) => (
  !drawing || !spriteSlot(set).isPixelArt || fits(set, drawing, tile, 3)
))
