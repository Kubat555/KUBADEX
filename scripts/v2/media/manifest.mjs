// The `media` phase: builds every part of public/media/v2 and its manifest.json, then replaces the tree.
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

  // `missing`: slugs without a picture of their own, pokemon ids without a cry. `sets`: the atlases, see buildAtlases.
  // The client looks for a picture in the set of the game, `black-white`, HOME and the artwork, then in the same places
  // for the species' default form. For a cry: `legacy` in the games of Gen 1–5, `latest`, then the default form's.
  const manifest = { missing: { ...art.missing, cries: cries.missing }, sets: atlases.sets }
  await writeTree(OUT_MEDIA, new Map([...art.files, ...atlases.files, ...cries.files, ['manifest.json', manifest]]))
}
