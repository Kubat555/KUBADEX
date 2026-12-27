// Where the drawing is in every artwork: src/data/artworkBounds.json, for the page of a Pokémon. The files are squares with
// the drawing in the middle, so a wide one like Kyogre has more empty square than picture. Run it again when a file in
// public/media/v2/art is new or changed:
//
//   node scripts/artwork-bounds.mjs      (5 s, no network)
//
// The file is `{ id of the row: [left, top, right, bottom] }`, the empty edges in whole per cent of the square, rounded down:
// the page cuts them off. A form is left out when the edges of its species fit it as well: the page takes those.
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const ART = path.join(ROOT, 'public/media/v2/art')
const INDEX = path.join(ROOT, 'public/data/v2/index.json')
const OUTPUT = path.join(ROOT, 'src/data/artworkBounds.json')

const VISIBLE = 16 // of 255: a fainter pixel is the edge of the compression, not of the drawing
const ALIKE = 1 // per cent more than the species has; less would cut the drawing
const AT_ONCE = 8

async function edgesOf(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height, channels } = info
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * channels + channels - 1] < VISIBLE) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
  }
  if (right < 0) throw new Error(`${file}: nothing is drawn in it`)
  const share = (pixels, size) => Math.floor((pixels / size) * 100)
  return [share(left, width), share(top, height), share(width - 1 - right, width), share(height - 1 - bottom, height)]
}

const { cols, rows: table } = JSON.parse(await fs.readFile(INDEX, 'utf8'))
const [ID, SLUG, SPECIES] = ['id', 'slug', 'species'].map((name) => cols.indexOf(name))

const edges = new Map() // id → edges
const queue = [...table]
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let row = queue.pop(); row; row = queue.pop()) edges.set(row[ID], await edgesOf(path.join(ART, `${row[SLUG]}.avif`)))
}))

const isAlike = (own, species) => own.every((edge, i) => edge >= species[i] && edge - species[i] <= ALIKE)
const lines = table
  .filter((row) => row[ID] === row[SPECIES] || !isAlike(edges.get(row[ID]), edges.get(row[SPECIES])))
  .sort((a, b) => a[ID] - b[ID])
  .map((row) => `  "${row[ID]}": ${JSON.stringify(edges.get(row[ID]))}`)
await fs.writeFile(OUTPUT, `{\n${lines.join(',\n')}\n}\n`)
console.log(`${path.relative(ROOT, OUTPUT)}: ${lines.length} of ${table.length} Pokémon and forms`)
