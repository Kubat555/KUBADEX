// The box covers of the 38 games: scripts/sources/covers/<slug>.webp, the whole box → src/assets/covers, read by
// src/lib/covers.js. Two pictures of each game: <slug>.avif, a square of the cover for every tile, and <slug>-box.avif, the
// whole box for the home page. Where the boxes come from: scripts/sources/manual/SOURCES.md.
//
//   node scripts/v2/tools/covers.mjs                    makes src/assets/covers again, without the network
//   node scripts/v2/tools/covers.mjs --download         first the boxes of the Switch games from Nintendo → scripts/sources/covers
//   node scripts/v2/tools/covers.mjs --import=<folder>  first <slug>.png of the folder → scripts/sources/covers
import fs from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { exists, writeFileAtomic } from '../lib/cache.mjs'
import { listFiles } from '../lib/files.mjs'
import { sha256 } from '../lib/hash.mjs'
import { BuildError, log } from '../lib/log.mjs'
import { loadManual } from '../lib/manual.mjs'
import { CACHE, COVER_SOURCES, OUT_COVERS } from '../lib/paths.mjs'
import { writeTree } from '../lib/write.mjs'
import { mapParallel, sharp } from '../media/encode.mjs'

// A tile is 150 CSS px at most, the box 224.
const TILE = { size: 300, avif: { quality: 50, effort: 4 } }
const BOX = { size: 600, avif: { quality: 55, effort: 4 } }
const SOURCE = { quality: 95, smartSubsample: true }

const NINTENDO = 'https://assets.nintendo.com/image/upload/'
const SWITCH = `${NINTENDO}ncom/en_US/products/games/switch/`

// `box`: the size without the white margin around it. The tile of a tall box is the top square of its paper, with the head of
// the Pokémon and the whole red Switch badge. `top` moves it down, 1 is the lowest place: here the title fits under the face.
const SWITCH_BOXES = {
  'lets-go-pikachu': {
    url: `${SWITCH}pokemon-let-s-go-pikachu/108307-switch-pokemon-lets-go-pikachu-us-1200x675`,
    bytes: 347_008,
    sha256: '4ba641b029a9cc4f2f3ea6830c1c0f3d1305ad6b2f87b55e7311e65ea18f852a',
    box: [413, 669],
    top: 0.68,
  },
  'lets-go-eevee': {
    url: `${SWITCH}pokemon-let-s-go-eevee/108323-switch-pokemon-lets-go-eevee-us-1200x675`,
    bytes: 193_890,
    sha256: '4618cb2d63b7a59da5b8ac6937b3982ccfe710fb057eee8d114e3e5209fa163f',
    box: [413, 669],
    top: 0.68,
  },
  sword: {
    url: `${SWITCH}pokemon-sword/110262-switch-pokemon-sword-us-1200x675`,
    bytes: 748_857,
    sha256: '564677fa24f4939709d93bd900d71cd2a46767cb0601648eb17a6561991c6a0d',
    box: [413, 669],
  },
  shield: {
    url: `${SWITCH}pokemon-shield/110457-switch-pokemon-shield-us-1200x675`,
    bytes: 766_784,
    sha256: 'cfa1e5efa353bdd5cf1702bd540ea301aeee96ab73f21ab77a1dc8bfa1000c72',
    box: [413, 669],
  },
  'brilliant-diamond': {
    url: `${SWITCH}pokemon-brilliant-diamond/114287-switch-pokemon-brilliant-diamond-us-1200x675`,
    bytes: 818_991,
    sha256: '713555d7cbae53d7730949be22d27081bc9eef204837c8d150bebbb6b0e13808',
    box: [440, 714],
  },
  'shining-pearl': {
    url: `${SWITCH}pokemon-shining-pearl/114377-switch-pokemon-shining-pearl-us-1200x675`,
    bytes: 783_312,
    sha256: '54d9206ba340d700554e933398d74c4323256adaa023c464aad78a7166c1b287',
    box: [440, 714],
  },
  'legends-arceus': {
    url: `${SWITCH}pokemon-legends-arceus-114390/114390-pokemon-legends-arceus-us-1200x675`,
    bytes: 783_611,
    sha256: '4ca3e3277aa5dd1942b15d04d9c01be65ce1a6e3ff679a1253b4c36e3a7c6168',
    box: [417, 675],
  },
  scarlet: {
    url: `${SWITCH}pokemon-scarlet-114549/114549-pokemon-scarlet-us-1200x675`,
    bytes: 850_281,
    sha256: 'f76e557118a91051a7d03196bd950130b8e98cb49d81ea3c849df9ff5c2a3b0a',
    box: [416, 675],
  },
  violet: {
    url: `${SWITCH}pokemon-violet-117452/117452-pokemon-violet-us-1200x675`,
    bytes: 841_064,
    sha256: 'b4a1a117122c65bc29cb12232ce04f8ee195119c2f4c008fd0ccedf1922e0048',
    box: [416, 675],
  },
  'legends-za': {
    url:
      `${NINTENDO}ncom/My%20Nintendo%20Store/EN-US/Nintendo%20Switch%20Software/` +
      'Pok%C3%A9mon%E2%84%A2%20Legends:%20Z-A%20%E2%80%93%20Nintendo%20Switch%20Edition/' +
      '121292-nintendo-pokemon-legends-z-a-switch-box-art-2000x2000',
    bytes: 1_721_021,
    sha256: 'ef7e4db999c2940a2b4beaeb6c892030214011739929792d5514ed971a6007cd',
    box: [1236, 2000],
  },
}

async function main() {
  const { download, import: folder } = readFlags()
  if (download) for (const slug of Object.keys(SWITCH_BOXES)) await downloadBox(slug)
  if (folder) await importBoxes(folder)
  await makePictures()
}

function readFlags() {
  try {
    return parseArgs({ options: { download: { type: 'boolean' }, import: { type: 'string' } } }).values
  } catch (err) {
    throw new BuildError(err.message)
  }
}

// --- scripts/sources/covers ---

/** The box of a Switch game, without the margin of the picture. The file of Nintendo stays in the build cache. */
async function downloadBox(slug) {
  const { url, bytes, sha256: expected, box } = SWITCH_BOXES[slug]
  const file = path.join(CACHE, 'covers', `${slug}.jpg`)
  const isCached = await exists(file)
  const data = isCached ? await fs.readFile(file) : await fetchFile(url)
  if (data.length !== bytes || sha256(data) !== expected) {
    throw new BuildError(`${slug}: another file than expected, ${data.length} bytes, sha256 ${sha256(data)}: ${isCached ? file : url}`)
  }
  if (!isCached) await writeFileAtomic(file, data)

  const picture = await sharp(data).trim({ background: '#fff', threshold: 20 }).png().toBuffer()
  const { width, height } = await sharp(picture).metadata()
  if (width !== box[0] || height !== box[1]) throw new BuildError(`${slug}: the box is ${width}×${height}, expected ${box.join('×')}`)
  await saveSource(slug, picture)
}

async function fetchFile(url) {
  const res = await fetch(url)
  if (!res.ok) throw new BuildError(`HTTP ${res.status} for ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

async function importBoxes(folder) {
  const files = (await listFiles(path.resolve(folder))).map(({ file }) => file).filter((file) => file.endsWith('.png'))
  if (!files.length) throw new BuildError(`No PNG files in ${folder}`)
  for (const file of files) await saveSource(file.slice(0, -'.png'.length), await fs.readFile(path.join(folder, file)))
}

async function saveSource(slug, picture) {
  const { data, info } = await sharp(picture)
    .flatten({ background: '#000' }) // a few points at the edge of Blue are translucent
    .webp(SOURCE)
    .toBuffer({ resolveWithObject: true })
  await writeFileAtomic(path.join(COVER_SOURCES, `${slug}.webp`), data)
  log(`  ${slug}.webp: ${info.width}×${info.height}, ${data.length} bytes`)
}

// --- src/assets/covers ---

async function makePictures() {
  const platformOf = new Map((await loadManual('cartridges')).map(({ slug, platform }) => [slug, platform]))
  const sources = await listFiles(COVER_SOURCES)
  if (!sources.length) throw new BuildError(`No boxes in ${COVER_SOURCES}`)

  const pictures = await mapParallel(sources, async ({ file }) => {
    const slug = path.basename(file, '.webp')
    if (!platformOf.has(slug)) throw new BuildError(`${file}: no such game in cartridges.json`)
    const source = await fs.readFile(path.join(COVER_SOURCES, file))
    return [
      [`${slug}.avif`, await makeTile(source, slug, platformOf.get(slug))],
      [`${slug}-box.avif`, await makeBox(source, platformOf.get(slug))],
    ]
  })
  await writeTree(OUT_COVERS, new Map(pictures.flat()))

  for (const [name, index] of [['tiles', 0], ['boxes', 1]]) {
    const sizes = pictures.map((pair) => [pair[index][0], pair[index][1].length])
    const [largest, bytes] = sizes.reduce((a, b) => (b[1] > a[1] ? b : a))
    const total = sizes.reduce((sum, [, size]) => sum + size, 0)
    log(`  ${sizes.length} ${name}, ${kilobytes(total)}, the largest ${largest}: ${kilobytes(bytes)}`)
  }
}

const kilobytes = (bytes) => `${(bytes / 1024).toFixed(1)} KB`

async function makeTile(source, slug, platform) {
  const { width, height } = await sharp(source).metadata()
  return sharp(source)
    .extract(squareOf(slug, platform, width, height))
    .resize(TILE.size, TILE.size)
    .avif(TILE.avif)
    .toBuffer()
}

/** The part of the box that a tile shows, without the white spine of the DS and 3DS boxes and without the plastic of the Switch. */
function squareOf(slug, platform, width, height) {
  if (platform === 'switch') {
    const paper = { left: 4, top: 17, width: 389, height: 634 } // on a box 413 px wide; all ten have the same proportions
    const px = (length) => Math.round((length * width) / 413)
    const size = px(paper.width)
    return { left: px(paper.left), top: px(paper.top + (paper.height - paper.width) * (SWITCH_BOXES[slug]?.top ?? 0)), width: size, height: size }
  }
  const size = Math.min({ ds: 440, '3ds': 455 }[platform] ?? width, height)
  return { left: platform === 'ds' ? width - size : 0, top: Math.floor((height - size) / 2), width: size, height: size }
}

async function makeBox(source, platform) {
  const image = platform === 'switch' ? await withoutCorners(source) : sharp(source)
  return image.resize(BOX.size, BOX.size, { fit: 'inside', withoutEnlargement: true }).avif(BOX.avif).toBuffer()
}

/** The case of a Switch game has round corners: the white outside of them becomes transparent. */
async function withoutCorners(source) {
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  const isOutside = (i) => data[i * 4 + 3] && Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) >= 246
  const edge = Array.from({ length: width * height }, (_, i) => i).filter((i) => {
    return i < width || i >= width * (height - 1) || i % width === 0 || i % width === width - 1
  })
  const queue = edge.filter(isOutside)
  while (queue.length) {
    const i = queue.pop()
    if (!isOutside(i)) continue
    data[i * 4 + 3] = 0
    const x = i % width
    if (x > 0) queue.push(i - 1)
    if (x < width - 1) queue.push(i + 1)
    if (i >= width) queue.push(i - width)
    if (i < width * (height - 1)) queue.push(i + width)
  }
  return sharp(data, { raw: info })
}

main().catch((err) => {
  console.error(err instanceof BuildError ? `\n${err.message}` : err)
  process.exitCode = 1
})
