// Official artwork and HOME renders, one AVIF per slug: art/<slug>.avif and home/<slug>.avif. Every Pokémon has both, so
// the site needs no list of them; a cosmetic form has only pictures of its own.
import fs from 'node:fs/promises'
import path from 'node:path'
import { log } from '../lib/log.mjs'
import { ART_DIR, SPRITE_SETS } from '../sources.mjs'
import { cachedEncode, mapParallel, sharp } from './encode.mjs'
import { findSprites } from './slugs.mjs'

// Output folder → source folders and encoding. A Pokémon without a picture in the first folder takes one from the next, then
// that of the default form of its species. The artwork keeps its native 475 px. HOME is only the regular colour: the shiny
// one exists in the atlases alone.
//
// The site keeps these files for a year (vercel.json) and their names have no hash: another picture under the same name reaches
// only new visitors.
const FOLDERS = {
  art: { dirs: [ART_DIR], params: { size: 475, avif: { quality: 60, effort: 4 } } },
  home: {
    dirs: [SPRITE_SETS.home.front, ART_DIR],
    params: { size: 256, avif: { quality: 50, effort: 4 } },
  },
}

/** Path in the media tree → Buffer. */
export async function buildArt({ spritesDir }, slugs) {
  const files = new Map()
  for (const [folder, { params }] of Object.entries(FOLDERS)) {
    const { pictures, ignored } = await findPictures(folder, spritesDir, slugs)
    const cacheParams = { ...params, encoder: sharp.versions }
    const images = await mapParallel(pictures, async ({ slug, file }) => {
      const source = await fs.readFile(file)
      return { slug, ...(await cachedEncode(source, cacheParams, () => toAvif(source, params))) }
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
 * What the files of an output folder are made of: `pictures`, `[{ slug, file, from? }]`, and `ignored`, the unused files
 * of the first source folder. `from` is there if the Pokémon has no picture in that folder: `koraidon in other/home`.
 */
export async function findPictures(folder, spritesDir, slugs) {
  const places = await Promise.all(
    FOLDERS[folder].dirs.map(async (dir) => ({ dir, ...(await findSprites(path.join(spritesDir, dir), slugs)) })),
  )
  const pictures = slugs.all.flatMap((slug) => {
    const own = places[0].files.get(slug)
    if (own) return [{ slug, file: own }]
    if (!slugs.speciesOf.has(slug)) return [] // a cosmetic form
    for (const owner of [slug, slugs.defaultOf.get(slugs.speciesOf.get(slug))]) {
      const place = places.find(({ files }) => files.has(owner))
      if (place) return [{ slug, file: place.files.get(owner), from: `${owner} in ${place.dir}` }]
    }
    throw new Error(`${folder}: no picture for ${slug}`)
  })
  return { pictures, ignored: places[0].ignored }
}

async function toAvif(source, { size, avif }) {
  return sharp(source).resize(size, size, { fit: 'inside', withoutEnlargement: true }).avif(avif).toBuffer()
}
