// Static dataset loaders with in-memory caching.
import games from '../data/v2/games.json'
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

// ---- moves, places and EV yields of the Gen 3 games ----

const built = new Map()

/** What `make()` puts together from files, once for each key. A failure is forgotten, like that of a file. */
function once(key, make) {
  if (!built.has(key)) {
    built.set(key, make().catch((error) => {
      built.delete(key)
      throw error
    }))
  }
  return built.get(key)
}

const MOVE_CLASSES = ['physical', 'special', 'status']

/**
 * The moves of a version group with the values of its games: `{ [slug]: { label, type, class, power, accuracy, pp, effect,
 * machine } }`, `machine` as "TM24" or null. Struggle is not one of them: nobody learns it. The type of Curse is `unknown`.
 */
export const loadMoves = (vg) => once(`moves ${vg}`, async () => {
  const [moves, names, effects] = await Promise.all([
    load(`data/v2/moves/${vg}.json`),
    load('data/v2/text/en/moves.json'),
    load('data/v2/text/en/move-effects.json'),
  ])
  return Object.fromEntries(
    Object.values(moves).filter(([slug]) => slug !== 'struggle').map((move) => [move[0], readMove(move, names, effects)]),
  )
})

// A row leaves out its last values when they are empty. `notes` are the keys of texts about this game alone.
function readMove([slug, type, category, power, accuracy, pp, , effect, chance, , machine, notes], names, effects) {
  const inThisGame = (notes ?? []).map((key) => `In this game: ${effects[key][0].toLowerCase()}${effects[key].slice(1)}`)
  return {
    label: names[slug],
    type: games.types[type],
    class: MOVE_CLASSES[category],
    power: power ?? null,
    accuracy: accuracy ?? null,
    pp,
    effect: [effects[effect].replaceAll('a chance', `a ${chance}% chance`), ...inThisGame].join(' ').replace(/ {2,}/g, ' '),
    machine: machine?.toUpperCase() ?? null,
  }
}

const LEARN_METHODS = ['level', 'machine', 'egg', 'tutor', 'other']

/**
 * Who learns a move in a version group: `{ [slug]: { level: [{ id, levels }], machine: [{ id }], egg, tutor, other } }`, all
 * five lists, by id. A move that nobody learns is absent. `id` is that of a row of loadRows(), so Deoxys and Castform are
 * there once for each form with moves of its own.
 */
export const loadLearners = (vg) => once(`learners ${vg}`, async () => {
  const [moves, learners] = await Promise.all([load(`data/v2/moves/${vg}.json`), load(`data/v2/learners/${vg}.json`)])
  return Object.fromEntries(Object.entries(learners).map(([move, list]) => [moves[move][0], readLearners(list)]))
})

// A Pokémon has a row for each level at which it learns the move.
function readLearners(list) {
  const learners = Object.fromEntries(LEARN_METHODS.map((method) => [method, []]))
  for (const [id, method, level] of list) {
    const group = learners[LEARN_METHODS[method]]
    if (LEARN_METHODS[method] !== 'level') group.push({ id })
    else if (group.at(-1)?.id === id) group.at(-1).levels.push(level)
    else group.push({ id, levels: [level] })
  }
  return learners
}

const V1_METHODS = { level: 'level-up', machine: 'machine', egg: 'egg', tutor: 'tutor', other: 'light-ball-egg' }

/** The moves of one Pokémon or form in a version group like `moves` of a v1 file, which knows no form: `[{ name, learn }]`. */
export async function loadMovesOf(id, vg) {
  const learners = await loadLearners(vg)
  return Object.entries(learners).flatMap(([name, lists]) => {
    const ways = Object.entries(lists).flatMap(([method, list]) => {
      const own = list.find((learner) => learner.id === id)
      return own ? (own.levels ?? [0]).map((level) => [V1_METHODS[method], level]) : []
    })
    return ways.length ? [{ name, learn: { [vg]: ways } }] : []
  })
}

/** The encounters of a game by area, `{ areas, enc }`: lib/encounters.js reads them. */
export const loadLocations = (game) => load(`data/v2/locations/${game}.json`)

/** `{ [species]: [hp, atk, def, spa, spd, spe] }`, the EV yields of Generation III. */
export const loadYields = () => load('data/v2/ev-yields.json')
