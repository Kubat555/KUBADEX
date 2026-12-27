// moves/<vg>.json (every move with the values it had in that game), learners/<vg>.json (who learns a move and how), and
// the English names and effect texts of the moves.
import { englishTexts, loadCsv } from './csv.mjs'
import { BuildError, log, warn } from './lib/log.mjs'
import { loadManual } from './lib/manual.mjs'

// `category` of a move, by the slugs of move_damage_classes.
const CATEGORIES = { physical: 0, special: 1, status: 2 }

// `method` of a learnset row.
const LEVEL = 0
const MACHINE = 1
const EGG = 2
const TUTOR = 3
const OTHER = 4

const CSV_METHODS = {
  'level-up': LEVEL,
  machine: MACHINE,
  egg: EGG,
  tutor: TUTOR,
  'stadium-surfing-pikachu': OTHER,
  'light-ball-egg': OTHER,
  'form-change': OTHER,
  'zygarde-cube': OTHER,
}

// Letter of a Showdown source: "9L40" level 40, "9M" machine, "9S6" event, "8R" move of a Rotom form.
const SHOWDOWN_METHODS = { L: LEVEL, M: MACHINE, S: OTHER, R: OTHER }

// Megas of a form that is not the default one of its species and has a learnset of its own (Bulbapedia, Mega Evolution).
const MEGA_OF = { 'floette-mega': 'floette-eternal', 'meowstic-female-mega': 'meowstic-female' }

/**
 * For the 22 version groups of the cartridges and Mega Dimension, by slug: `movesByVg` holds the content of
 * moves/<vg>.json, `learnersByVg` of learners/<vg>.json (rows by Pokémon id, method, level; level 0 = on evolution).
 *
 * `movesEn` and `effectsEn`: text/en/moves.json and text/en/move-effects.json. The second has every `effect` and
 * `effectNote` that the move files refer to.
 */
export async function buildMoves({ showdown, meta, dexFiles }) {
  // Ids from 10001 are the Shadow moves of Colosseum and XD.
  const moves = (await loadCsv('moves')).rows.filter((move) => move.id < 10000)
  const cartridgeVgs = new Set(meta.cartridges.map((cartridge) => cartridge.vg))
  const vgs = meta.versionGroups.filter((vg) => cartridgeVgs.has(vg.slug) || vg.slug === 'mega-dimension')

  const learnsets = new Map([
    ...(await loadCsvLearnsets(vgs.filter((vg) => vg.learnset !== 'showdown'))),
    ...(await loadShowdownLearnsets({ showdown, moves, meta, dexFiles })),
  ])
  const idOf = moveIds(moves)
  const machines = await loadMachines(idOf, meta)
  // A game and its DLC are one game here: the DLC of Legends: Z-A adds TMs and Pokémon to those of the base game.
  const taught = new Map()
  for (const vg of vgs) {
    const ids = [...machines.get(gameOf(vg)).keys(), ...learnsets.get(vg.slug).map(([, moveId]) => moveId)]
    taught.set(gameOf(vg), new Set([...(taught.get(gameOf(vg)) ?? []), ...ids]))
  }

  const valuesIn = await loadValues(idOf)
  const { notes, notesIn, textOf } = await loadEffects()
  const typeIndex = new Map((await loadCsv('types')).rows.map((type) => [type.id, meta.types.indexOf(type.identifier)]))
  const categoryOf = await loadCategories()

  const movesByVg = new Map()
  const effectIds = new Set()
  for (const vg of vgs) {
    const file = {}
    for (const move of moves) {
      if (move.generation_id > vg.gen) continue
      const values = valuesIn(vg, move)
      if (values.effect_id !== null) effectIds.add(values.effect_id)
      file[move.id] = [
        move.identifier,
        typeIndex.get(values.type_id),
        categoryOf(vg, values),
        meaningful(values.power),
        meaningful(values.accuracy),
        values.pp,
        values.priority,
        values.effect_id,
        meaningful(values.effect_chance),
        taught.get(gameOf(vg)).has(move.id) ? 1 : 0,
        machines.get(gameOf(vg)).get(move.id) ?? null,
        notesIn(vg, values.effect_id),
      ]
    }
    movesByVg.set(vg.slug, file)
  }

  const names = await englishTexts('move_names')
  const movesEn = Object.fromEntries(moves.map((move) => [move.identifier, names.get(move.id)]))
  const effectsEn = Object.fromEntries([...effectIds, ...notes.map((note) => note.key)].map((key) => [key, textOf(key)]))
  const learnersByVg = new Map(vgs.map((vg) => [vg.slug, buildLearners(learnsets.get(vg.slug))]))

  await report({ vgs, moves, machines, learnsets, effectsEn, notes })
  return { movesByVg, learnersByVg, movesEn, effectsEn }
}

/** The base version group of a DLC, any other version group itself. */
const gameOf = (vg) => vg.dlcOf ?? vg.slug

/**
 * PokéAPI usually leaves the cell empty when there is no number: a status move, a power that varies, a move that never
 * misses. Some moves have 0 or 1 there instead (Burning Bulwark, Ruination, Hidden Power before X/Y).
 */
const meaningful = (number) => (number > 1 ? number : null)

// --- values of a version group ---

/** `(vg, move) → row of moves.csv` with the values the move had in that version group. */
async function loadValues(idOf) {
  const { rows: vgRows, byId: vgById } = await loadCsv('version_groups')
  const orderOf = new Map(vgRows.map((vg) => [vg.identifier, vg.order]))
  const typeIds = new Map((await loadCsv('types')).rows.map((type) => [type.identifier, type.id]))
  // The manual tables name fields as the output does, only the type is a column with an id.
  const cell = (field, value) =>
    field === 'type' ? { column: 'type_id', value: typeIds.get(value) } : { column: field, value }

  // One list for both sources, because one field of a move can have changes in both: Recover had 20 PP before
  // Diamond/Pearl (PokéAPI) and 10 before Scarlet/Violet (manual).
  const changes = []
  for (const { move_id: moveId, changed_in_version_group_id: vgId, ...old } of (await loadCsv('move_changelog')).rows) {
    for (const [column, value] of Object.entries(old)) {
      // An empty cell = this value did not change.
      if (value !== null) changes.push({ moveId, before: vgById.get(vgId).order, column, value })
    }
  }
  for (const { move, vg, field, old } of await loadManual('move-changes')) {
    changes.push({ moveId: idOf(move), before: orderOf.get(vg), ...cell(field, old) })
  }
  // From the newest to the oldest; the sort is stable, so at the same version group the manual rows stay last.
  const changesOf = Map.groupBy(changes.toSorted((a, b) => b.before - a.before), (change) => change.moveId)

  const overridesOf = Map.groupBy(
    (await loadManual('move-overrides-za')).map(({ move, vgs, field, value }) => ({ moveId: idOf(move), vgs, ...cell(field, value) })),
    (override) => override.moveId,
  )

  return (vg, move) => {
    const values = { ...move }
    for (const { before, column, value } of changesOf.get(move.id) ?? []) if (vg.order < before) values[column] = value
    for (const { vgs, column, value } of overridesOf.get(move.id) ?? []) if (vgs.includes(vg.slug)) values[column] = value
    return values
  }
}

/** Up to Generation III the category of a damaging move depends on its type, later on the move. */
async function loadCategories() {
  const { byId: classes } = await loadCsv('move_damage_classes')
  const { byId: types } = await loadCsv('types')
  return (vg, { type_id, damage_class_id }) => {
    const own = CATEGORIES[classes.get(damage_class_id).identifier]
    if (own === CATEGORIES.status || vg.gen > 3) return own
    return CATEGORIES[classes.get(types.get(type_id).damage_class_id).identifier]
  }
}

/**
 * Effect texts. A note tells how an effect worked before the version group in its key, `<effectId>@<vgSlug>`:
 * `notesIn(vg, effectId)` is the list of keys that apply in `vg`, or null.
 */
async function loadEffects() {
  const { byId: vgById } = await loadCsv('version_groups')
  const fixes = await loadManual('effect-notes-fixes')
  const notes = (await loadCsv('move_effect_changelog')).rows.map(({ id, effect_id: effectId, changed_in_version_group_id }) => {
    const { identifier, order } = vgById.get(changed_in_version_group_id)
    const key = `${effectId}@${identifier}`
    return { id, key, effectId, before: order, onlyIn: fixes[key]?.vgs }
  })
  const noteTexts = await englishTexts('move_effect_changelog_prose', 'effect')
  const texts = new Map([
    ...(await englishTexts('move_effect_prose', 'short_effect')),
    ...notes.map((note) => [note.key, noteTexts.get(note.id)]),
  ])
  const notesOf = Map.groupBy(notes, (note) => note.effectId)
  return {
    notes,
    notesIn: (vg, effectId) => {
      const found = (notesOf.get(effectId) ?? []).filter(({ onlyIn, before }) => onlyIn?.includes(vg.slug) ?? vg.order < before)
      return found.length ? found.map((note) => note.key) : null
    },
    textOf: (key) => {
      const text = fixes[key]?.text ?? texts.get(key)
      if (!text) throw new BuildError(`PokéAPI has no English text for the move effect ${key}`)
      return text
    },
  }
}

/** Base version group of a game → Map of move id → name of its machine there: `tm24`, `hm03`, `tr99`. */
async function loadMachines(idOf, meta) {
  const { byId: items } = await loadCsv('items')
  const { byId: vgById } = await loadCsv('version_groups')
  const games = new Map(meta.versionGroups.map((vg) => [vg.slug, gameOf(vg)]))
  const machines = new Map([...games.values()].map((game) => [game, new Map()]))
  for (const { version_group_id, item_id, move_id } of (await loadCsv('machines')).rows) {
    machines.get(games.get(vgById.get(version_group_id).identifier)).set(move_id, items.get(item_id).identifier)
  }
  // PokéAPI has 17 of the 100 TMs of this game.
  const bdspTms = await loadManual('bdsp-tms')
  machines.set('brilliant-diamond-shining-pearl', new Map(bdspTms.map(({ tm, move }) => [idOf(move), tm])))
  return machines
}

/** Slug of a move in a manual table → its id. */
function moveIds(moves) {
  const ids = new Map(moves.map((move) => [move.identifier, move.id]))
  return (slug) => {
    if (!ids.has(slug)) throw new BuildError(`A manual table names an unknown move "${slug}"`)
    return ids.get(slug)
  }
}

// --- learnsets: version group → rows [pokemonId, moveId, method, level]; the level is null for other methods ---

async function loadCsvLearnsets(vgs) {
  const { rows: vgRows } = await loadCsv('version_groups')
  const idOfVg = new Map(vgRows.map((vg) => [vg.identifier, vg.id]))
  const rowsOfVg = new Map(vgs.map((vg) => [idOfVg.get(vg.slug), []]))
  const methods = new Map(
    (await loadCsv('pokemon_move_methods')).rows.map(({ id, identifier }) => [id, CSV_METHODS[identifier]]),
  )
  for (const row of (await loadCsv('pokemon_moves')).rows) {
    const rows = rowsOfVg.get(row.version_group_id)
    if (!rows) continue
    const method = methods.get(row.pokemon_move_method_id)
    if (method === undefined) throw new BuildError(`pokemon_moves: unexpected method ${row.pokemon_move_method_id}`)
    rows.push([row.pokemon_id, row.move_id, method, method === LEVEL ? row.level : null])
  }
  return vgs.map((vg) => [vg.slug, rowsOfVg.get(idOfVg.get(vg.slug))])
}

/**
 * Legends: Z-A and Mega Dimension. Showdown has one table for both, so a Pokémon goes to the version group whose dex has
 * its species.
 *
 * Showdown writes a form down only as far as it differs from its species. Such a form gets the learnset of the species
 * and its own additions, if it is in the game: it has an entry in the learnsets, or no "not available" mark in
 * formats-data (no mark at all means "as the species"), or it is one of the new Megas.
 */
async function loadShowdownLearnsets({ showdown, moves, meta, dexFiles }) {
  const { rows: allPokemon } = await loadCsv('pokemon')
  const { byId: species } = await loadCsv('pokemon_species')
  const newMegas = await loadManual('megas-za')
  const idOfSlug = new Map(allPokemon.map((pokemon) => [pokemon.identifier, pokemon.id]))
  const defaults = allPokemon.filter((pokemon) => pokemon.is_default)
  const defaultOf = new Map(defaults.map((pokemon) => [pokemon.species_id, pokemon.id]))
  const idOfKey = new Map([
    ...defaults.map((pokemon) => [showdownKey(species.get(pokemon.species_id).identifier), pokemon.id]),
    ...allPokemon.map((pokemon) => [showdownKey(pokemon.identifier), pokemon.id]),
    ...Object.entries(await loadManual('showdown-keys')).map(([key, slug]) => [key, idOfSlug.get(slug)]),
  ])

  const own = new Map() // pokemon id → rows [moveId, method, level]
  const moveOfKey = new Map(moves.map((move) => [showdownKey(move.identifier), move.id]))
  for (const [key, { learnset = {} }] of Object.entries(showdown.learnsets)) {
    const id = idOfKey.get(key)
    const rows = showdownRows(key, learnset, moveOfKey)
    // The patterns of Vivillon have empty entries, and in PokéAPI they are not Pokémon of their own.
    if (id !== undefined) own.set(id, rows)
    else if (rows.length) throw new BuildError(`Showdown learnsets: no Pokémon for the key "${key}"`)
  }
  const available = new Set(
    Object.entries(showdown.formatsData).filter(([, entry]) => entry.isNonstandard == null).map(([key]) => idOfKey.get(key)),
  )

  const learnsets = new Map()
  const vgOfSpecies = new Map()
  for (const vg of meta.versionGroups.filter((vg) => vg.learnset === 'showdown')) {
    learnsets.set(vg.slug, [])
    for (const dex of vg.dexes) for (const [speciesId] of dexFiles.get(`dex/${dex}.json`)) vgOfSpecies.set(speciesId, vg.slug)
  }
  const inherited = []
  const left = []
  for (const { id, identifier: slug, species_id } of allPokemon) {
    if (!vgOfSpecies.has(species_id)) continue
    let rows = own.get(id)
    if (!rows && !available.has(id) && !newMegas[slug]) {
      left.push(slug)
      continue
    }
    if (!rows?.some(([, method]) => method !== OTHER)) {
      const base = idOfSlug.get(MEGA_OF[slug]) ?? defaultOf.get(species_id)
      if (id === base || !own.has(base)) throw new BuildError(`Showdown learnsets: nothing for ${slug}`)
      rows = [...own.get(base), ...(rows ?? [])]
      inherited.push(slug)
    }
    const target = learnsets.get(vgOfSpecies.get(species_id))
    for (const [moveId, method, level] of rows) target.push([id, moveId, method, level])
  }
  log(`  Legends: Z-A, forms with the learnset of their species: ${inherited.length}`)
  log(`  Legends: Z-A, forms left without a learnset (not in the game by Showdown): ${left.join(', ')}`)
  return learnsets
}

/** Showdown spells slugs without separators: `mr-mime-galar` → `mrmimegalar`. */
const showdownKey = (slug) => slug.replace(/[^a-z0-9]/g, '')

function showdownRows(key, learnset, moveOfKey) {
  const rows = new Map() // two events with one move are one row
  for (const [move, sources] of Object.entries(learnset)) {
    const moveId = moveOfKey.get(move)
    if (!moveId) throw new BuildError(`Showdown learnsets, ${key}: unknown move "${move}"`)
    for (const source of sources) {
      const method = SHOWDOWN_METHODS[source[1]]
      if (method === undefined) throw new BuildError(`Showdown learnsets, ${key}: unknown source "${source}" of ${move}`)
      const level = method === LEVEL ? Number(source.slice(2)) : null
      rows.set(`${moveId} ${method} ${level}`, [moveId, method, level])
    }
  }
  return [...rows.values()]
}

/** `{moveId: [[pokemonId, method, level?], …]}` */
function buildLearners(learnset) {
  const learners = {}
  const sorted = learnset.toSorted((a, b) => a[0] - b[0] || a[2] - b[2] || a[3] - b[3])
  for (const [pokemonId, moveId, method, level] of sorted) {
    learners[moveId] ??= []
    learners[moveId].push([pokemonId, method, level])
  }
  return learners
}

async function report({ vgs, moves, machines, learnsets, effectsEn, notes }) {
  const { byId: pokemon } = await loadCsv('pokemon')
  const speciesIn = (vg) => new Set(learnsets.get(vg.slug).map(([id]) => pokemon.get(id).species_id)).size
  log(`  moves: ${moves.length}, in ${vgs.length} version groups`)
  log(`  TMs, HMs and TRs: ${vgs.map((vg) => `${vg.slug} ${machines.get(gameOf(vg)).size}`).join(', ')}`)
  log(`  learners, species: ${vgs.map((vg) => `${vg.slug} ${speciesIn(vg)}`).join(', ')}`)
  log(`  move effects: ${Object.keys(effectsEn).length - notes.length} and ${notes.length} notes about older games`)
  const without = moves.filter((move) => move.effect_id === null)
  const byGen = Map.groupBy(without, (move) => move.generation_id)
  const counts = [...byGen].map(([gen, list]) => `${list.length} of Generation ${gen}`).join(', ')
  if (without.length) warn(`moves without an effect in PokéAPI: ${without.length} (${counts})`)
}
