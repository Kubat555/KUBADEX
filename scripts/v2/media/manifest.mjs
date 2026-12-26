// The `media` phase: builds every part of public/media/v2 and its manifest.json, then replaces the tree.
import { OUT_MEDIA } from '../lib/paths.mjs'
import { writeTree } from '../lib/write.mjs'
import { buildArt } from './art.mjs'
import { buildAtlases } from './atlas.mjs'
import { loadMediaSlugs } from './slugs.mjs'

/** `sources`: the result of ensure(). */
export async function buildMedia(sources) {
  const slugs = await loadMediaSlugs()
  const art = await buildArt(sources, slugs)
  const atlases = await buildAtlases(sources, slugs)

  // `missing`: slugs without a file of their own. `sets`: the atlases, see buildAtlases. The client looks for a picture
  // in the set of the game, `black-white`, HOME and the artwork, then in the same places for the species' default form.
  const manifest = { missing: art.missing, sets: atlases.sets }
  await writeTree(OUT_MEDIA, new Map([...art.files, ...atlases.files, ['manifest.json', manifest]]))
}
