// locations/<version>.json: the places of a game and the Pokémon met there (wild ones, gifts, trades…), and the same
// encounters by Pokémon.
import { englishTexts, loadCsv } from './csv.mjs'
import { log, warn } from './lib/log.mjs'

// Not real places: PokéAPI puts the Pokémon given away at events in `hoenn-pokecenter` and `kanto-pokecenter`.
const EVENTS_LOCATION = /-pokecenter$/

/**
 * `locationFiles`: path in the data tree → `{ areas, enc }`, for every cartridge except National; both lists are empty
 * for a game without encounters in PokéAPI. A row of `enc` is one row of PokéAPI, so a Pokémon has several of them in
 * one area: by slot, level and conditions. Rows go by area, method and slot; the base game comes before its DLC.
 *
 * `byPokemon`: Pokémon id → `{ version: rows }`, the same rows with the slug of the area in place of the two ids.
 *
 * The slug of an area is the slug of its location plus what sets the area apart: `mt-ember`, `mt-ember-b1f`.
 */
export async function buildEncounters({ meta }) {
  const areas = await loadAreas()
  const encounters = await loadEncounters(meta)
  const rowsOf = Map.groupBy(
    encounters.filter((row) => !EVENTS_LOCATION.test(areas.get(row.areaId).location)),
    (row) => row.version,
  )

  const locationFiles = new Map()
  const byPokemon = new Map()
  for (const { slug: cartridge, versions } of meta.cartridges) {
    if (!versions) continue // National
    const file = { areas: [], enc: [] }
    const indexOf = new Map()
    for (const version of versions) {
      for (const { areaId, pokemonId, values } of rowsOf.get(version) ?? []) {
        const area = areas.get(areaId)
        if (!indexOf.has(areaId)) {
          indexOf.set(areaId, file.areas.length)
          file.areas.push({ ...area, ...(version !== cartridge && { dlc: true }) })
        }
        file.enc.push([indexOf.get(areaId), pokemonId, ...values])
        if (!byPokemon.has(pokemonId)) byPokemon.set(pokemonId, {})
        const own = byPokemon.get(pokemonId)
        own[cartridge] ??= []
        own[cartridge].push([area.slug, ...values])
      }
    }
    locationFiles.set(`locations/${cartridge}.json`, file)
  }

  report({ meta, locationFiles, encounters, rowsOf })
  return { locationFiles, byPokemon }
}

/** All encounters, sorted; `values` is the common end of a row: `[methodIdx, min, max, chance, condIdx[]?]`. */
async function loadEncounters(meta) {
  const versions = (await loadCsv('versions')).byId
  const slots = (await loadCsv('encounter_slots')).byId
  const methodIndex = await indexById('encounter_methods', meta.encounterMethods)
  const conditionIndex = await indexById('encounter_condition_values', meta.encounterConditionValues)

  const conditionsOf = new Map()
  for (const { encounter_id: id, encounter_condition_value_id } of (await loadCsv('encounter_condition_value_map')).rows) {
    if (!conditionsOf.has(id)) conditionsOf.set(id, [])
    conditionsOf.get(id).push(conditionIndex.get(encounter_condition_value_id))
  }

  return (await loadCsv('encounters')).rows
    .map((row) => {
      const slot = slots.get(row.encounter_slot_id)
      const method = methodIndex.get(slot.encounter_method_id)
      const conditions = conditionsOf.get(row.id)?.toSorted((a, b) => a - b)
      return {
        id: row.id,
        version: versions.get(row.version_id).identifier,
        areaId: row.location_area_id,
        pokemonId: row.pokemon_id,
        method,
        slot: slot.slot, // null for a method without slots: a gift, a static Pokémon
        values: [method, row.min_level, row.max_level, slot.rarity, conditions ?? null],
      }
    })
    .sort((a, b) => a.areaId - b.areaId || a.method - b.method || a.slot - b.slot || a.id - b.id)
}

/** Id in a PokéAPI table → index in the list of meta.json that was made from it. */
async function indexById(table, list) {
  const indexOf = new Map(list.map(({ slug }, i) => [slug, i]))
  return new Map((await loadCsv(table)).rows.map((row) => [row.id, indexOf.get(row.identifier)]))
}

/** Area id → `{ slug, location, en, region }`. */
async function loadAreas() {
  const locations = (await loadCsv('locations')).byId
  const regions = (await loadCsv('regions')).byId
  const nameOf = await loadNames()
  return new Map(
    (await loadCsv('location_areas')).rows.map((area) => {
      const { id, identifier: location, region_id } = locations.get(area.location_id)
      const slug = area.identifier ? `${location}-${area.identifier}` : location
      const isWhole = !area.identifier || area.identifier === 'area'
      const en = nameOf({ slug, areaId: area.id, locationId: id, isWhole })
      return [area.id, { slug, location, en, region: regions.get(region_id)?.identifier }]
    }),
  )
}

/** Location id → English name, "Route 1 (Hau’oli Outskirts)"; a few locations have none. */
export async function locationNames() {
  const names = await englishTexts('location_names')
  const subtitles = await englishTexts('location_names', 'subtitle')
  return new Map([...names].map(([id, name]) => [id, subtitles.get(id) ? `${name} (${subtitles.get(id)})` : name]))
}

/**
 * English name of an area. PokéAPI has official names for locations only. Its names of areas are descriptions by its
 * editors, with slips in the plain ones ("Road 101", "Sinjoy Ruins"), so an area that is the whole location gets the
 * name of the location, and a part of it the description: "Mount Moon (B1F)". A part without one also gets the name of
 * the location. A few areas have two descriptions; the later one, which englishTexts takes, is the better one.
 */
async function loadNames() {
  const names = await locationNames()
  const descriptions = await englishTexts('location_area_prose')
  return ({ slug, areaId, locationId, isWhole }) => {
    const name = names.get(locationId)
    // The slug tells a route from "Victory Road 2".
    const description = descriptions
      .get(areaId)
      ?.replace(/\bRoad (\d+)/g, (road, number) => (slug.includes(`route-${number}`) ? `Route ${number}` : road))
    return isWhole ? (name ?? description) : (description ?? name)
  }
}

function report({ meta, locationFiles, encounters, rowsOf }) {
  const files = meta.cartridges
    .filter((cartridge) => cartridge.versions)
    .map((cartridge) => ({ ...cartridge, ...locationFiles.get(`locations/${cartridge.slug}.json`) }))
  const filled = files.filter(({ enc }) => enc.length)
  const empty = files.filter(({ enc }) => !enc.length)
  log(`  encounters / areas: ${filled.map(({ slug, enc, areas }) => `${slug} ${enc.length}/${areas.length}`).join(', ')}`)
  log(`  no encounters in PokéAPI: ${empty.map(({ slug }) => slug).join(', ')}`)

  const all = Map.groupBy(encounters, (row) => row.version)
  const dropped = [...all].map(([version, rows]) => [version, rows.length - (rowsOf.get(version)?.length ?? 0)])
  log(`  event gifts left out: ${dropped.filter(([, count]) => count).map((entry) => entry.join(' ')).join(', ')}`)

  const unnamed = new Set(files.flatMap(({ areas }) => areas.filter((area) => !area.en).map((area) => area.slug)))
  if (unnamed.size) warn(`areas without an English name in PokéAPI: ${[...unnamed].join(', ')}`)
  const foreign = files.flatMap(({ slug, regions, areas }) =>
    areas.filter(({ region }) => !regions.includes(region)).map((area) => `${area.slug} (${area.region}) in ${slug}`),
  )
  if (foreign.length) warn(`areas outside the regions of their game: ${foreign.join(', ')}`)
}
