// Media slugs: the name of a pokemon or a cosmetic form in the media file names, and how sprite files map to it.
import fs from 'node:fs/promises'
import path from 'node:path'
import { loadCsv } from '../csv.mjs'

/**
 * `all`: every media slug, first the pokemon, then the cosmetic forms, both by id. A pokemon and its default form are
 * one slug, the pokemon's own: `unown`, not `unown-a`.
 *
 * `bySprite`: name of a sprite file without ".png" (`<pokemon_id>` or `<species_id>-<form_identifier>`) → slug.
 */
export async function loadMediaSlugs() {
  const pokemon = await loadCsv('pokemon')
  const all = new Set()
  const bySprite = new Map()
  for (const { id, identifier } of pokemon.rows) {
    all.add(identifier)
    bySprite.set(String(id), identifier)
  }
  for (const form of (await loadCsv('pokemon_forms')).rows) {
    const owner = pokemon.byId.get(form.pokemon_id)
    const slug = form.is_default ? owner.identifier : form.identifier
    all.add(slug)
    if (form.form_identifier === null) continue
    // Two pokemon of a species can share a form identifier (849-gmax is Amped and Low Key): such a name has no slug.
    const name = `${owner.species_id}-${form.form_identifier}`
    bySprite.set(name, bySprite.has(name) ? null : slug)
  }
  return { all: [...all], bySprite }
}

/**
 * The sprites of one folder: `files` (slug → path, in the order of `all`), `missing` (slugs without a file) and
 * `ignored` (file names that are not a slug: eggs, placeholders, beta sprites).
 */
export async function findSprites(dir, { all, bySprite }) {
  const names = (await fs.readdir(dir)).filter((name) => name.endsWith('.png')).sort()
  const found = new Map()
  const ignored = []
  for (const name of names) {
    const sprite = name.slice(0, -'.png'.length)
    const slug = bySprite.get(sprite)
    if (!slug) ignored.push(name)
    // A default form can have two files, 201.png and 201-a.png: the one by pokemon id wins.
    else if (!found.has(slug) || /^\d+$/.test(sprite)) found.set(slug, path.join(dir, name))
  }
  return {
    files: new Map(all.filter((slug) => found.has(slug)).map((slug) => [slug, found.get(slug)])),
    missing: all.filter((slug) => !found.has(slug)),
    ignored,
  }
}
