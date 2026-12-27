// EV hotspots: where to grind effort values of one stat in one game.
import { REPEATABLE_METHODS, areaName, byArea, placeByLocation } from './encounters'
import { STAT_ORDER } from './utils'

// In the Safari Zone no Pokémon can be knocked out, and the tables B to I of Altering Cave came with an event that was never held.
const isUseless = ({ slug, location }) => /-safari-zone$/.test(location) || /-altering-cave-[b-i]$/.test(slug)

// a place whose best method yields less than this per encounter is not worth listing
const MIN_EV = 0.1

/**
 * The places of a map ranked by the expected EVs of `stat` per wild encounter, best first. One trains in one area with one
 * method, so a place is worth as much as its best table: EV = Σ over its Pokémon (chance / 100 × EV yield of `stat`). At equal EVs
 * the easier method goes first, then the order of the file.
 *
 * @param {object} p
 * @param {object} p.file    loadLocations() of the game
 * @param {Array}  p.places  `places` of the map of its region
 * @param {object} p.yields  loadYields()
 * @returns {Array<{ slug: string, label: string, area: string, method: string, ev: number,
 *                   mons: Array<{ id: number, chance: number, yield: number }> }>}
 *          `area`: areaName() of that table; `mons`: its Pokémon that yield the stat, the biggest share of the EVs first
 */
export function rankHotspots({ file, places, yields, stat, limit = 12 }) {
  const placeOf = placeByLocation(places)
  const statIndex = STAT_ORDER.indexOf(stat)
  const tables = []
  for (const { area, method, mons: all } of byArea(file)) {
    const place = placeOf.get(area.location)
    const ease = REPEATABLE_METHODS.indexOf(method)
    if (!place || ease === -1 || isUseless(area)) continue
    const mons = all.map(({ id, chance }) => ({ id, chance, yield: yields[id][statIndex] })).filter((mon) => mon.yield)
    const hundredths = mons.reduce((sum, mon) => sum + mon.chance * mon.yield, 0) // whole numbers, so that equal EVs are equal
    if (hundredths / 100 >= MIN_EV) tables.push({ place, area, method, ease, hundredths, mons })
  }
  tables.sort((a, b) => b.hundredths - a.hundredths || a.ease - b.ease)

  const best = new Map() // the first table of each place
  for (const table of tables) if (!best.has(table.place)) best.set(table.place, table)
  return [...best.values()].slice(0, limit).map(({ place, area, method, hundredths, mons }) => ({
    slug: place.slug,
    label: place.label,
    area: areaName(area, place.slug),
    method,
    ev: hundredths / 100,
    mons: mons.sort((a, b) => b.chance * b.yield - a.chance * a.yield),
  }))
}
