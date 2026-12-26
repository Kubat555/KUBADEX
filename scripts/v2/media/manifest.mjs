// The `media` phase: builds every part of public/media/v2 and its manifest.json, then replaces the tree.
import { OUT_MEDIA } from '../lib/paths.mjs'
import { writeTree } from '../lib/write.mjs'
import { buildArt } from './art.mjs'
import { loadMediaSlugs } from './slugs.mjs'

/** `sources`: the result of ensure(). */
export async function buildMedia(sources) {
  const slugs = await loadMediaSlugs()
  const art = await buildArt(sources, slugs)

  // `missing`: slugs without a file of their own; the client shows the default form of the species instead.
  const manifest = { missing: art.missing }
  await writeTree(OUT_MEDIA, new Map([...art.files, ['manifest.json', manifest]]))
}
