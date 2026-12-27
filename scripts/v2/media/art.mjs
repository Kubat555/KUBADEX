// Official artwork and HOME renders, one AVIF per slug: art/<slug>.avif and home/<slug>.avif. Every Pokémon has both, so
// the site needs no list of them; a cosmetic form has only pictures of its own.
import fs from 'node:fs/promises'
import path from 'node:path'
import { log } from '../lib/log.mjs'
import { ART_DIR, SPRITE_SETS } from '../sources.mjs'
import { cachedEncode, mapParallel, sharp } from './encode.mjs'
import { findSprites } from './slugs.mjs'

const PIXEL_ART = SPRITE_SETS['black-white'].front

// Output folder → source folders and encoding. A Pokémon without a picture in the first folder takes one from the next, then
// that of the default form of its species. The artwork keeps its native 475 px. HOME is only the regular colour: the shiny
// one exists in the atlases alone.
const FOLDERS = {
  art: { dirs: [ART_DIR], params: { size: 475, avif: { quality: 60, effort: 4 } } },
  home: {
    dirs: [SPRITE_SETS.home.front, PIXEL_ART, ART_DIR],
    params: { size: 256, avif: { quality: 50, effort: 4 } },
  },
}

/** Path in the media tree → Buffer. */
export async function buildArt({ spritesDir }, slugs) {
  const files = new Map()
  for (const [folder, { params }] of Object.entries(FOLDERS)) {
    const { pictures, ignored } = await findPictures(folder, spritesDir, slugs)
    const images = await mapParallel(pictures, async ({ slug, dir, file }) => {
      const source = await fs.readFile(file)
      const options = dir === PIXEL_ART ? { ...params, pixelArt: true } : params
      const cacheParams = { ...options, encoder: sharp.versions }
      return { slug, ...(await cachedEncode(source, cacheParams, () => toAvif(source, options))) }
    })
    for (const { slug, data } of images) files.set(`${folder}/${slug}.avif`, data)

    const megabytes = images.reduce((sum, { data }) => sum + data.length, 0) / 1e6
    const borrowed = pictures.filter(({ from }) => from).map(({ slug }) => slug)
    const without = slugs.all.length - pictures.length
    log(`  ${folder}: ${images.length} files, ${megabytes.toFixed(1)} MB, encoded ${images.filter((i) => !i.cached).length}`)
    log(`  ${folder}: no picture of their own: ${borrowed.join(', ')}`)
    log(`  ${folder}: no picture for ${without} cosmetic forms; ignored files: ${ignored.join(', ') || 'none'}`)
  }
  return files
}

/**
 * What the files of an output folder are made of: `pictures`, `[{ slug, dir, file, from? }]`, and `ignored`, the unused files
 * of the first source folder. `from` is there if the Pokémon has no picture in that folder: `koraidon in other/home`.
 */
export async function findPictures(folder, spritesDir, slugs) {
  const places = await Promise.all(
    FOLDERS[folder].dirs.map(async (dir) => ({ dir, ...(await findSprites(path.join(spritesDir, dir), slugs)) })),
  )
  const pictures = slugs.all.flatMap((slug) => {
    const own = places[0].files.get(slug)
    if (own) return [{ slug, dir: places[0].dir, file: own }]
    if (!slugs.speciesOf.has(slug)) return [] // a cosmetic form
    for (const owner of [slug, slugs.defaultOf.get(slugs.speciesOf.get(slug))]) {
      const place = places.find(({ files }) => files.has(owner))
      if (place) return [{ slug, dir: place.dir, file: place.files.get(owner), from: `${owner} in ${place.dir}` }]
    }
    throw new Error(`${folder}: no picture for ${slug}`)
  })
  return { pictures, ignored: places[0].ignored }
}

async function toAvif(source, { size, avif, pixelArt }) {
  const image = pixelArt
    ? await enlarge(source, size)
    : sharp(source).resize(size, size, { fit: 'inside', withoutEnlargement: true })
  return image.avif(avif).toBuffer()
}

/** A pixel sprite on a canvas like that of HOME: without its empty margin, every pixel enlarged a whole number of times. */
async function enlarge(source, size) {
  const { data, info } = await sharp(source).trim().png().toBuffer({ resolveWithObject: true })
  const scale = Math.floor(size / Math.max(info.width, info.height))
  const [width, height] = [info.width * scale, info.height * scale]
  const [left, top] = [Math.floor((size - width) / 2), Math.floor((size - height) / 2)]
  return sharp(data)
    .resize(width, height, { kernel: 'nearest' })
    .extend({ left, right: size - width - left, top, bottom: size - height - top, background: { r: 0, g: 0, b: 0, alpha: 0 } })
}
