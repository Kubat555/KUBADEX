// Official artwork and HOME renders, one AVIF per slug: art/<slug>.avif and home/<slug>.avif.
import fs from 'node:fs/promises'
import path from 'node:path'
import { log } from '../lib/log.mjs'
import { ART_DIR, SPRITE_SETS } from '../sources.mjs'
import { cachedEncode, mapParallel, sharp } from './encode.mjs'
import { findSprites } from './slugs.mjs'

// Output folder → source folder and encoding. The artwork keeps its native 475 px. HOME is only the regular colour:
// the shiny one exists in the atlases alone.
const FOLDERS = {
  art: { dir: ART_DIR, params: { size: 475, avif: { quality: 60, effort: 4 } } },
  home: { dir: SPRITE_SETS.home.front, params: { size: 256, avif: { quality: 50, effort: 4 } } },
}

/** Returns `files` (path in the media tree → Buffer) and `missing` ({art, home}: slugs without an image). */
export async function buildArt({ spritesDir }, slugs) {
  const files = new Map()
  const missing = {}
  for (const [folder, { dir, params }] of Object.entries(FOLDERS)) {
    const sprites = await findSprites(path.join(spritesDir, dir), slugs)
    const cacheParams = { ...params, encoder: sharp.versions }
    const images = await mapParallel([...sprites.files], async ([slug, file]) => {
      const source = await fs.readFile(file)
      return { slug, ...(await cachedEncode(source, cacheParams, () => toAvif(source, params))) }
    })
    for (const { slug, data } of images) files.set(`${folder}/${slug}.avif`, data)
    missing[folder] = sprites.missing

    const megabytes = images.reduce((sum, { data }) => sum + data.length, 0) / 1e6
    log(`  ${folder}: ${images.length} files, ${megabytes.toFixed(1)} MB, encoded ${images.filter((i) => !i.cached).length}`)
    log(`  ${folder}: no image for ${sprites.missing.length} slugs; ignored files: ${sprites.ignored.join(', ') || 'none'}`)
  }
  return { files, missing }
}

function toAvif(source, { size, avif }) {
  return sharp(source).resize(size, size, { fit: 'inside', withoutEnlargement: true }).avif(avif).toBuffer()
}
