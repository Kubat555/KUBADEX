// `evolution` of pokemon/<slug>.json: the ways to evolve within a family and the games where each of them works.
import { loadCsv } from './csv.mjs'
import { BuildError, log } from './lib/log.mjs'
import { loadManual } from './lib/manual.mjs'

// Conditions of an edge → columns of pokemon_evolution. The names follow the columns, so that they are easy to look up.
const VALUES = {
  minLevel: 'minimum_level',
  timeOfDay: 'time_of_day',
  minHappiness: 'minimum_happiness',
  minBeauty: 'minimum_beauty',
  minAffection: 'minimum_affection',
  relativePhysicalStats: 'relative_physical_stats', // Attack against Defense: 1 higher, 0 equal, −1 lower
  partySpecies: 'party_species_id',
  tradeSpecies: 'trade_species_id',
  minMoveCount: 'minimum_move_count', // of usedMove
  minSteps: 'minimum_steps',
  minDamageTaken: 'minimum_damage_taken',
  expr: 'condition_expression', // postfix, over the variables of evolution_variables: "PID 16 >> 10 % 4 <="
  chance: 'percentage_chance', // how often `expr` holds
}
const SLUGS = {
  item: ['trigger_item_id', 'items'],
  heldItem: ['held_item_id', 'items'],
  location: ['location_id', 'locations'],
  gender: ['gender_id', 'genders'],
  knownMove: ['known_move_id', 'moves'],
  usedMove: ['used_move_id', 'moves'],
  knownMoveType: ['known_move_type_id', 'types'],
  partyType: ['party_type_id', 'types'],
}
const FLAGS = {
  needsOverworldRain: 'needs_overworld_rain',
  turnUpsideDown: 'turn_upside_down',
  needsMultiplayer: 'needs_multiplayer',
  nearSpecialRock: 'near_special_rock',
}

/**
 * Species id → `{ chain, edges }`, the same for the whole family. An edge is one row of PokéAPI (two, if the friendship it
 * needs changed while the row holds):
 * `{ from, to, since, until?, trigger, region?, fromForm?, toForm?, …conditions }`. It works from version group `since`
 * to `until`, both by `order`; edges with the same species, forms and games are different ways to do the same. Which of
 * them work in one game: evolutionsIn.
 *
 * `formSlugs`: form id → slug, the one that `forms` of the file has.
 */
export async function loadEvolutions({ meta, formSlugs }) {
  const { rows: allSpecies, byId: species } = await loadCsv('pokemon_species')
  const triggers = (await loadCsv('evolution_triggers')).byId
  const regions = (await loadCsv('regions')).byId
  const conditionsOf = await loadConditions()

  const edges = splitByFriendship(await loadPeriods(meta), { meta, eras: await loadManual('friendship') })
    .map(({ row, since, until }) => ({
      from: species.get(row.evolved_species_id).evolves_from_species_id,
      to: row.evolved_species_id,
      since,
      until,
      trigger: triggers.get(row.evolution_trigger_id).identifier,
      region: regions.get(row.region_id)?.identifier,
      fromForm: formSlugs.get(row.required_pokemon_form_id),
      toForm: formSlugs.get(row.evolved_pokemon_form_id),
      ...conditionsOf(row),
    }))
    .sort((a, b) => a.to - b.to || a.since - b.since) // then by id, the order of the table

  const edgesOf = Map.groupBy(edges, (edge) => species.get(edge.to).evolution_chain_id)
  report({ meta, edges, edgesOf })
  return new Map(
    allSpecies.map(({ id, evolution_chain_id: chain }) => [id, { chain, edges: edgesOf.get(chain) ?? [] }]),
  )
}

/**
 * The edges that work in one game: `order` is that of its version group, `regions` those of the cartridge (National has
 * none).
 *
 * An edge with a region works only in the games of that region, and there it replaces the common edge between the same
 * Pokémon: Pikachu becomes Alolan Raichu in Alola and never the ordinary one. Only an edge for a time of day leaves the
 * common one in place: Cubone becomes Alolan Marowak at night and the ordinary one by day.
 */
export function evolutionsIn(edges, { order, regions = [] }) {
  const here = edges.filter(
    ({ since, until = Infinity, region }) => since <= order && order <= until && (!region || regions.includes(region)),
  )
  const regional = here.filter((edge) => edge.region && !edge.timeOfDay)
  return here.filter(
    (edge) => edge.region || !regional.some(({ to, fromForm }) => to === edge.to && fromForm === edge.fromForm),
  )
}

/**
 * All rows of pokemon_evolution with their `since` and `until`. A row holds until a later game has another one for the
 * same species, forms and region: Magneton evolves on Mt. Coronet, from Black/White on in Chargestone Cave. Rows of the
 * same game do not end each other.
 */
async function loadPeriods(meta) {
  const vgs = (await loadCsv('version_groups')).byId
  const { rows } = await loadCsv('pokemon_evolution')

  // A DLC is a part of its game: Kubfu evolves in Sword/Shield, not from the next version group on.
  const vgBySlug = new Map(meta.versionGroups.map((vg) => [vg.slug, vg]))
  const orderOf = (row) => {
    const vg = vgBySlug.get(vgs.get(row.version_group_id).identifier)
    return (vgBySlug.get(vg.dlcOf) ?? vg).order
  }

  const periods = []
  const keyOf = (row) =>
    [row.evolved_species_id, row.required_pokemon_form_id, row.evolved_pokemon_form_id, row.region_id].join()
  for (const same of Map.groupBy(rows, keyOf).values()) {
    for (const row of same) {
      const since = orderOf(row)
      const next = Math.min(...same.map(orderOf).filter((order) => order > since))
      periods.push({ row, since, until: next === Infinity ? undefined : next - 1 })
    }
  }

  const species = (await loadCsv('pokemon_species')).byId
  const triggers = (await loadCsv('evolution_triggers')).byId
  const { rows: locations, byId: places } = await loadCsv('locations')
  // What PokéAPI does not know. An entry names one row by species, game and trigger, and by its location if there are
  // several. Without `since` it says when the row ends; with `since` the row works again from there to `until`, in `place`
  // if that game has another one.
  const known = [...periods]
  for (const { species: slug, vg, trigger, location, since, until, place } of await loadManual('evolution-overrides')) {
    const found = known.filter(
      ({ row }) =>
        species.get(row.evolved_species_id).identifier === slug &&
        vgs.get(row.version_group_id).identifier === vg &&
        triggers.get(row.evolution_trigger_id).identifier === trigger &&
        (!location || places.get(row.location_id)?.identifier === location),
    )
    if (found.length !== 1) {
      throw new BuildError(`evolution-overrides.json: ${slug}, ${vg}, ${trigger}: ${found.length} rows in PokéAPI, not 1`)
    }
    if (since) {
      const there = place && locations.find(({ identifier }) => identifier === place)
      if (place && !there) throw new BuildError(`evolution-overrides.json: ${slug}: no location ${place}`)
      // A copy: the rows of loadCsv are shared.
      const row = there ? { ...found[0].row, location_id: there.id } : found[0].row
      periods.push({ row, since, until: until ?? undefined })
    } else {
      found[0].until = until ?? undefined
    }
  }
  return periods.sort((a, b) => a.row.id - b.row.id)
}

/**
 * How much friendship an evolution needs depends on the game and not on the Pokémon. PokéAPI has one number in a row, mostly
 * that of today, so a row which holds in games with different numbers becomes one period for each number.
 */
function splitByFriendship(periods, { meta, eras }) {
  const limits = eras.map(({ fromGen, toGen, value }) => {
    const orders = meta.versionGroups.filter(({ gen }) => fromGen <= gen && gen <= (toGen ?? gen)).map(({ order }) => order)
    return { value, first: Math.min(...orders), last: toGen ? Math.max(...orders) : Infinity }
  })
  return periods.flatMap((period) => {
    if (period.row.minimum_happiness === null) return [period]
    return limits.flatMap(({ value, first, last }) => {
      const since = Math.max(period.since, first)
      const until = Math.min(period.until ?? Infinity, last)
      if (since > until) return []
      // A copy: the rows of loadCsv are shared.
      const row = { ...period.row, minimum_happiness: value }
      return [{ row, since, until: until === Infinity ? undefined : until }]
    })
  })
}

/** `(row) → conditions of the edge`, only those that the row has. */
async function loadConditions() {
  const tables = new Map()
  for (const [, table] of Object.values(SLUGS)) tables.set(table, (await loadCsv(table)).byId)
  const { rows: natures } = await loadCsv('natures')

  return (row) => {
    const conditions = {}
    for (const [key, column] of Object.entries(VALUES)) conditions[key] = row[column] ?? undefined
    for (const [key, [column, table]] of Object.entries(SLUGS)) {
      conditions[key] = tables.get(table).get(row[column])?.identifier
    }
    for (const [key, column] of Object.entries(FLAGS)) conditions[key] = row[column] ? true : undefined
    // Bit n is the nature with id n + 1.
    const mask = row.nature_bitmask
    conditions.natures = mask
      ? natures.filter(({ id }) => mask & (1 << (id - 1))).map((nature) => nature.identifier)
      : undefined
    return conditions
  }
}

function report({ meta, edges, edgesOf }) {
  const count = (test) => edges.filter(test).length
  log(
    `  evolutions: ${edges.length} in ${edgesOf.size} families; ${count((edge) => edge.until)} ended by a later game, ` +
      `${count((edge) => edge.region)} of one region`,
  )
  const orderOf = new Map(meta.versionGroups.map((vg) => [vg.slug, vg.order]))
  const games = new Map(meta.cartridges.filter((game) => game.versions).map((game) => [game.vg, game.regions]))
  const counts = [...games].map(([vg, regions]) => `${vg} ${evolutionsIn(edges, { order: orderOf.get(vg), regions }).length}`)
  log(`  evolutions by game: ${counts.join(', ')}`)
}
