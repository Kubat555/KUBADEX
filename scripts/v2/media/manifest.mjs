// The `media` phase: builds every part of public/media/v2, then replaces the tree.
import { OUT_MEDIA } from '../lib/paths.mjs'
import { writeTree } from '../lib/write.mjs'
import { buildArt } from './art.mjs'
import { buildAtlases } from './atlas.mjs'
import { buildCries } from './cries.mjs'
import { loadMediaSlugs } from './slugs.mjs'

/** `sources`: the result of ensure(). */
export async function buildMedia(sources) {
  const slugs = await loadMediaSlugs()
  const art = await buildArt(sources, slugs)
  const atlases = await buildAtlases(sources, slugs)
  const cries = await buildCries(sources)

  // There is no list of these files: each Pokémon has art/<slug>.avif and home/<slug>.avif, its cry in a game is
  // cries/<cry of the game>/<id>.mp3, and sets/<sprite set of the game>.json names the atlases.
  await writeTree(OUT_MEDIA, new Map([...art, ...atlases, ...cries]))
}
