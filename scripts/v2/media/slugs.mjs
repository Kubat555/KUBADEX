// Media slugs: the name of a pokemon or a cosmetic form in the media file names, and how sprite files map to it.
import fs from 'node:fs/promises'
import path from 'node:path'
import { loadCsv } from '../csv.mjs'

/**
 * `all`: every media slug, first the pokemon, then the cosmetic forms, both by id. A pokemon and its default form are
 * one slug, the pokemon's own: `unown`, not `unown-a`.
 *
 * `bySprite`: name of a sprite file without ".png" (`<pokemon_id>` or `<species_id>-<form_identifier>`) → slug.
 *
 * `speciesOf`: slug of a pokemon → species id; a cosmetic form is not in it. `defaultOf`: species id → slug of its default
 * pokemon.
 */
export async function loadMediaSlugs() {
  const pokemon = await loadCsv('pokemon')
  const all = new Set()
  const bySprite = new Map()
  const speciesOf = new Map()
  const defaultOf = new Map()
  for (const { id, identifier, species_id: species, is_default: isDefault } of pokemon.rows) {
    all.add(identifier)
    bySprite.set(String(id), identifier)
    speciesOf.set(identifier, species)
    if (isDefault) defaultOf.set(species, identifier)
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
  return { all: [...all], bySprite, speciesOf, defaultOf }
}

// Files with a wrong picture in the pinned sources, left out as if they were not there.
const WRONG = [
  'x-y/shiny/201.png', // Unown X, not A
  'x-y/shiny/201-a.png',
  'omega-ruby-alpha-sapphire/shiny/716-neutral.png', // Xerneas from X/Y; the one of this game is 716.png
]

/**
 * The sprites of one folder: `files` (slug → path, in the order of `all`) and `ignored` (file names that are not a slug:
 * eggs, placeholders, beta sprites; and the WRONG files).
 */
export async function findSprites(dir, { all, bySprite }) {
  const names = (await fs.readdir(dir)).filter((name) => name.endsWith('.png')).sort()
  const found = new Map()
  const ignored = []
  for (const name of names) {
    const sprite = name.slice(0, -'.png'.length)
    const slug = bySprite.get(sprite)
    const file = path.join(dir, name)
    if (!slug || WRONG.some((end) => file.endsWith(path.normalize(end)))) ignored.push(name)
    // A default form can have two files, 422.png and 422-west.png: the one with the form name wins. Where they differ,
    // the one by id is wrong: shiny Shellos in the regular colours, Xerneas in its other form, an older Flabébé.
    else if (!found.has(slug) || !/^\d+$/.test(sprite)) found.set(slug, file)
  }
  return {
    files: new Map(all.filter((slug) => found.has(slug)).map((slug) => [slug, found.get(slug)])),
    ignored,
  }
}
