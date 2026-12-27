// Static dataset loaders with in-memory caching.
import { fullNameOf } from './names'

const cache = new Map()

function load(path) {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(import.meta.env.BASE_URL + path)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`)
          // The host's SPA rewrite answers a missing JSON file with the HTML shell and status 200.
          if (!(r.headers.get('content-type') || '').includes('json')) throw new Error('response is not JSON')
          return r.json()
        })
        .catch((cause) => {
          // Never keep a failed request cached, otherwise a transient error sticks until reload.
          cache.delete(path)
          throw new Error(`Failed to load ${path}`, { cause })
        }),
    )
  }
  return cache.get(path)
}

export const loadIndex = () => load('data/index.json')
export const loadMoves = () => load('data/moves.json')
export const loadByLocation = () => load('data/encounters-by-location.json')
export const loadLearners = () => load('data/move-learners.json')
export const loadPokemon = (id) => load(`data/pokemon/${id}.json`)

export const spriteUrl = (id, kind = 'gen3') => `${import.meta.env.BASE_URL}sprites/${kind}/${id}.png`

// ---- v2: every game, every form ----

let rows = null

/**
 * Every Pokémon and form with its names, the species first (rows[species - 1]), one array for the whole tab:
 * `{ id, slug, species, speciesSlug, form, isDefault, types, stats, gen, avail, past, name, label, names }`.
 * `types` are indexes in games.json and `stats` those of the latest games: eraRows() has the values of a game.
 */
export function loadRows() {
  rows ??= Promise.all([
    load('data/v2/index.json'),
    load('data/v2/text/en/names.json'),
    load('data/v2/text/en/forms.json'),
  ])
    .then(([index, names, labels]) => readRows(index, names, labels))
    .catch((error) => {
      rows = null
      throw error
    })
  return rows
}

// index.json is a table: `cols` are the fields, a row leaves out its last ones when they are empty.
function readRows({ cols, rows }, names, labels) {
  return rows.map((values) => {
    const row = Object.fromEntries(cols.map((col, i) => [col, values[i] ?? null]))
    row.speciesSlug = row.form ? row.slug.slice(0, -row.form.length - 1) : row.slug
    row.isDefault = row.id === row.species
    row.name = names[row.species]
    row.label = labels[row.slug] ?? null
    row.names = [row.slug, row.name, fullNameOf(row)] // everything the search looks in
    return row
  })
}

/** `[[species, number], ...]` in the order of a regional dex. */
export const loadDex = (slug) => load(`data/v2/dex/${slug}.json`)
/** Everything about one Pokémon or form, by the slug of its row. */
export const loadEntry = (slug) => load(`data/v2/pokemon/${slug}.json`)
/** Where the sprites of a set are in its atlases: `{ box, files: [[file, width, height]], frames: { slug: [file index, x, y, w, h] } }`. */
export const loadFrames = (set, shiny = false) => load(`media/v2/sets/${set}${shiny ? '-shiny' : ''}.json`)
export const loadAbilityNames = () => load('data/v2/text/en/abilities.json')
export const loadAbilityEffects = () => load('data/v2/text/en/ability-effects.json')
/** `{ slug: name }`; the evolution tree asks for them when a way in it names one. */
export const loadItemNames = () => load('data/v2/text/en/items.json')
export const loadLocationNames = () => load('data/v2/text/en/locations.json')
export const loadMoveNames = () => load('data/v2/text/en/moves.json')

/** The artwork of a Pokémon or form, by the slug of its row. */
export const artUrl = (slug) => `${import.meta.env.BASE_URL}media/v2/art/${slug}.avif`
/** `cry` of the cartridge: the sound of the old games or of the new ones; `id` of the row. */
export const gameCryUrl = (cry, id) => `${import.meta.env.BASE_URL}media/v2/cries/${cry}/${id}.mp3`
