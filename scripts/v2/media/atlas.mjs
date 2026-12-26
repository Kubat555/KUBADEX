// Sprite atlases: the front and shiny sprites of every sprite set, up to 100 frames per image.
import fs from 'node:fs/promises'
import path from 'node:path'
import { sha8 } from '../lib/hash.mjs'
import { log } from '../lib/log.mjs'
import { SPRITE_SETS } from '../sources.mjs'
import { cachedEncode, mapParallel, sharp } from './encode.mjs'
import { findSprites } from './slugs.mjs'

const FRAMES_PER_ATLAS = 100

// Gen 1–5 is pixel art: lossless. `trim` cuts a frame to its visible pixels: the canvas of Gen 1–2 is mostly empty.
const PIXELS = { webp: { lossless: true, exact: true } }
const PIXELS_TRIMMED = { trim: true, ...PIXELS }
// Gen 6 is small renders of the 3D models, already cut to their outline: lossless would be up to twice as heavy.
const RENDERS = { avif: { quality: 75, effort: 4 } }

const PARAMS = {
  'red-blue': PIXELS_TRIMMED,
  yellow: PIXELS_TRIMMED,
  gold: PIXELS_TRIMMED,
  silver: PIXELS_TRIMMED,
  crystal: PIXELS_TRIMMED,
  'ruby-sapphire': PIXELS,
  emerald: PIXELS,
  'firered-leafgreen': PIXELS,
  'diamond-pearl': PIXELS,
  platinum: PIXELS,
  'heartgold-soulsilver': PIXELS,
  'black-white': PIXELS,
  'x-y': RENDERS,
  'omega-ruby-alpha-sapphire': RENDERS,
  home: { size: 128, avif: { quality: 50, effort: 4 } },
}

/**
 * Returns `files` (path in the media tree → Buffer) and `sets`, the section of the manifest:
 * `{set: {box, files, frames, shiny?}}`. `box` is the largest frame width and height of the set, `files` are paths in
 * the media tree, `frames` and `shiny` are `{slug: [index in files, x, y, w, h]}`.
 */
export async function buildAtlases({ spritesDir }, slugs) {
  const files = new Map()
  const sets = {}
  for (const [set, dirs] of Object.entries(SPRITE_SETS)) {
    const front = await buildFrames(set, path.join(spritesDir, dirs.front), slugs, '')
    const shiny = dirs.shiny && (await buildFrames(set, path.join(spritesDir, dirs.shiny), slugs, '-shiny'))
    const atlases = [...front.atlases, ...(shiny?.atlases ?? [])]
    for (const { name, data } of atlases) files.set(name, data)

    const places = atlases.flatMap(({ layout }) => layout.places)
    sets[set] = {
      box: [Math.max(...places.map(([, , w]) => w)), Math.max(...places.map(([, , , h]) => h))],
      files: atlases.map(({ name }) => name),
      frames: indexFrames(front.atlases, 0),
      shiny: shiny && indexFrames(shiny.atlases, front.atlases.length),
    }

    const megabytes = atlases.reduce((sum, { data }) => sum + data.length, 0) / 1e6
    const count = [`${front.count} front`, ...(shiny ? [`${shiny.count} shiny`] : [])].join(' + ')
    const encoded = atlases.filter(({ cached }) => !cached).length
    log(`  atlas ${set}: ${count} in ${atlases.length} files, ${megabytes.toFixed(2)} MB, encoded ${encoded}`)
    const ignored = [...front.ignored, ...(shiny?.ignored ?? []).map((name) => `shiny/${name}`)]
    if (ignored.length) log(`  atlas ${set}: ignored files: ${ignored.join(', ')}`)
  }
  return { files, sets }
}

/** The atlases of one sprite folder, `atlas/<set>/<n><suffix>.<hash8>.<ext>`; the frames keep the order of the slugs. */
async function buildFrames(set, dir, slugs, suffix) {
  const params = PARAMS[set]
  const sprites = await findSprites(dir, slugs)
  const all = [...sprites.files]
  const parts = []
  for (let i = 0; i < all.length; i += FRAMES_PER_ATLAS) parts.push(all.slice(i, i + FRAMES_PER_ATLAS))

  const atlases = await mapParallel(parts, async (part) => {
    const frames = []
    for (const [slug, file] of part) frames.push({ slug, ...(await readFrame(await fs.readFile(file), params)) })
    const layout = arrange(frames)
    const image = await cachedEncode(
      Buffer.concat(frames.map(({ source }) => source)),
      { ...params, layout, encoder: sharp.versions },
      () => encodeAtlas(frames, layout, params),
    )
    return { slugs: frames.map(({ slug }) => slug), layout, ...image }
  })
  const ext = params.webp ? 'webp' : 'avif'
  return {
    atlases: atlases.map((atlas, n) => ({ ...atlas, name: `atlas/${set}/${n}${suffix}.${sha8(atlas.data)}.${ext}` })),
    count: all.length,
    ignored: sprites.ignored,
  }
}

function indexFrames(atlases, firstFile) {
  return Object.fromEntries(
    atlases.flatMap(({ slugs, layout }, n) => slugs.map((slug, i) => [slug, [firstFile + n, ...layout.places[i]]])),
  )
}

/**
 * One frame: the bytes of its file, `load()` → the decoded image, and the rectangle of that image to take. The size of a
 * scaled frame is known in advance, so its large source is only decoded when the atlas is not in the cache.
 */
async function readFrame(source, { size, trim }) {
  if (size) {
    const fit = { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }
    const load = () => decode(sharp(source).resize(size, size, fit))
    return { source, load, left: 0, top: 0, width: size, height: size }
  }
  const image = await decode(sharp(source))
  const area = trim ? visibleArea(image) : { left: 0, top: 0, width: image.width, height: image.height }
  return { source, load: () => image, ...area }
}

/** RGBA bytes of an image. */
async function decode(image) {
  // toColourspace: some PNGs are greyscale and would come with two channels.
  const { data, info } = await image.toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  if (info.channels !== 4) throw new Error(`Expected RGBA, got ${info.channels} channels`)
  return { data, width: info.width, height: info.height }
}

/** The smallest rectangle with every pixel that is not fully transparent. */
function visibleArea({ data, width, height }) {
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < 0) throw new Error('An empty sprite')
  return { left, top, width: right - left + 1, height: bottom - top + 1 }
}

/**
 * Puts the frames in rows, the tallest first, on a sheet that is about square: `places` are [x, y, w, h] in the order
 * of the frames. A frame starts on a multiple of 8 px and has at least 1 empty px after it, so two sprites never share
 * an 8×8 block of the AVIF encoder, and a sprite drawn at a fractional scale takes no pixels from its neighbour.
 */
function arrange(frames) {
  const cell = (length) => Math.ceil((length + 1) / 8) * 8
  const area = frames.reduce((sum, { width, height }) => sum + cell(width) * cell(height), 0)
  const maxWidth = Math.max(Math.ceil(Math.sqrt(area)), ...frames.map(({ width }) => cell(width)))

  const places = []
  let [x, y, rowHeight] = [0, 0, 0]
  const tallestFirst = [...frames.keys()].sort((a, b) => frames[b].height - frames[a].height || a - b)
  for (const i of tallestFirst) {
    const { width, height } = frames[i]
    if (x + cell(width) > maxWidth) {
      x = 0
      y += rowHeight
      rowHeight = 0
    }
    places[i] = [x, y, width, height]
    x += cell(width)
    rowHeight = Math.max(rowHeight, cell(height))
  }
  return {
    width: Math.max(...places.map(([left, , w]) => left + w)),
    height: Math.max(...places.map(([, top, , h]) => top + h)),
    places,
  }
}

async function encodeAtlas(frames, { width, height, places }, { webp, avif }) {
  const sheet = Buffer.alloc(width * height * 4)
  for (const [i, { load, left, top }] of frames.entries()) {
    const image = await load()
    const [x, y, w, h] = places[i]
    for (let row = 0; row < h; row++) {
      const from = ((top + row) * image.width + left) * 4
      image.data.copy(sheet, ((y + row) * width + x) * 4, from, from + w * 4)
    }
  }
  const atlas = sharp(sheet, { raw: { width, height, channels: 4 } })
  return (webp ? atlas.webp(webp) : atlas.avif(avif)).toBuffer()
}
