// Encounters of a Gen 3 game by place, from its file of loadLocations(): `areas` are `{ slug, location, en, region }`, and a row
// of `enc` is [index of the area, Pokémon id, index of the method, min level, max level, chance in %, conditions?].
// A place of the map can have several areas, the floors of a cave for example, each with a table of its own: the chances of a
// method add up to 100 % within one area, so they are never added up over the areas of a place.
import games from '../data/v2/games.json'

/** The methods that can be repeated, the easiest first. The others happen once per save file: gifts, static Pokémon, trades. */
export const REPEATABLE_METHODS = [
  'walk', 'surf', 'seaweed', 'old-rod', 'good-rod', 'super-rod', 'feebas-tile-fishing', 'rock-smash',
]

const cache = new WeakMap() // file → its tables

/**
 * The tables of a game, one for each area and method in the order of the file: `[{ area, method, mons: [{ id, min, max,
 * chance }] }]`. `area` is that of the file. A Pokémon has several slots in a table; they are one entry here. The same array
 * every time for the same file.
 */
export function byArea(file) {
  if (!cache.has(file)) cache.set(file, readTables(file))
  return cache.get(file)
}

function readTables({ areas, enc }) {
  const tables = new Map()
  for (const [areaIndex, id, methodIndex, min, max, chance] of enc) {
    const key = `${areaIndex} ${methodIndex}`
    if (!tables.has(key)) tables.set(key, { area: areas[areaIndex], method: games.encounterMethods[methodIndex], mons: new Map() })
    const { mons } = tables.get(key)
    const mon = mons.get(id)
    if (!mon) {
      mons.set(id, { id, min, max, chance })
      continue
    }
    mon.min = Math.min(mon.min, min)
    mon.max = Math.max(mon.max, max)
    mon.chance = Math.min(100, mon.chance + chance) // two static Voltorb of 100 % are still 100 %
  }
  return [...tables.values()].map((table) => ({ ...table, mons: [...table.mons.values()] }))
}

/** All locations that are one place on the map: `areas` of a place are the slugs of the locations drawn together with it. */
export const locationsOf = ({ slug, areas = [] }) => [slug, ...areas]

/** Location → its place, for the `places` of a map. */
export const placeByLocation = (places) => new Map(places.flatMap((place) => locationsOf(place).map((slug) => [slug, place])))

// Areas whose English name does not say in brackets at its end what sets them apart, or says too much.
const AREA_NAMES = {
  'celadon-city-prize-corner': 'Prize Corner',
  'cinnabar-island-cinnabar-lab': 'Cinnabar Lab',
  'hoenn-route-119-weather-institute': 'Weather Institute',
  'hoenn-safari-zone-neacro-bike-area': 'northeast',
  'hoenn-safari-zone-nwmach-bike-area': 'northwest',
  'hoenn-safari-zone-se': 'southeast',
  'hoenn-safari-zone-sw': 'southwest',
  'kanto-route-2-north-towards-pewter-city': 'north',
  'kanto-route-2-south-towards-viridian-city': 'south',
  'kanto-route-3-pokemon-center': 'Pokémon Center',
  'kanto-route-4-pokemon-center': 'Pokémon Center',
  'mt-ember-1f-cave-behind-team-rocket': '1F',
  'mt-ember-summit': 'summit',
  'shoal-cave-b2f': 'B2F',
  'shoal-cave-b3f': 'B3F',
  'shoal-cave-high-tide': 'high tide',
  'shoal-cave-low-tide': 'low tide',
  'sky-pillar-apex': 'apex',
}

/** What an area is called within its place, "B1F" or "back", or the name of a location drawn together with it; '' = the whole place. */
export function areaName({ slug, location, en }, placeSlug) {
  if (slug === location || slug === `${location}-area`) return location === placeSlug ? '' : en
  return AREA_NAMES[slug] ?? (en.match(/\((.+)\)$/)?.[1] ?? en).replace('/', ', ')
}

/**
 * The Pokémon of a place by method: `[{ method, many, mons: [{ id, min, max, chance, area, varies }] }]`, the methods that can
 * be repeated first, the Pokémon with the best chance first. `slugs` are the locationsOf() the place.
 *
 * `many`: the method has tables in several areas. Then the levels are those of all of them, the chance is that of the area where
 * the Pokémon is most common, and `area` is the areaName() of that one: "Lv 14–40, up to 65%, back". `varies`: the chance is not
 * the same in all of these areas; only then "up to" is true.
 */
export function atPlace(file, slugs) {
  const methods = new Map()
  for (const { area, method, mons } of byArea(file)) {
    if (!slugs.includes(area.location)) continue
    if (!methods.has(method)) methods.set(method, { tables: 0, mons: new Map() })
    const group = methods.get(method)
    group.tables++
    for (const mon of mons) {
      const known = group.mons.get(mon.id)
      const best = known && known.chance >= mon.chance ? known : { ...mon, area: areaName(area, slugs[0]) }
      group.mons.set(mon.id, {
        ...best,
        min: Math.min(mon.min, known?.min ?? mon.min),
        max: Math.max(mon.max, known?.max ?? mon.max),
        chances: [...(known?.chances ?? []), mon.chance],
      })
    }
  }
  const order = [...new Set([...REPEATABLE_METHODS, ...methods.keys()])].filter((method) => methods.has(method))
  return order.map((method) => {
    const { tables, mons } = methods.get(method)
    const many = tables > 1 && REPEATABLE_METHODS.includes(method)
    return {
      method,
      many,
      mons: [...mons.values()]
        .map(({ chances, ...mon }) => ({ ...mon, varies: many && (chances.length < tables || new Set(chances).size > 1) }))
        .sort((a, b) => b.chance - a.chance),
    }
  })
}

/**
 * Where a Pokémon is in a game: `[{ slug, label, region, onMap, methods: [{ method, many, min, max, chance, area }] }]`, one
 * entry for each place of the map; a location that is not one of `places` stands for itself.
 *
 * `many`: the chance is not the same in all areas of the place (an area without the Pokémon counts as 0 %), so it is that of the
 * best one, `area`. The levels are always those of all areas.
 */
export function placesOf(file, id, places) {
  const placeOf = placeByLocation(places)
  const found = new Map()
  for (const [areaIndex, monId] of file.enc) {
    if (monId !== id) continue
    const area = file.areas[areaIndex]
    const place = placeOf.get(area.location)
    const slug = place?.slug ?? area.location
    if (!found.has(slug)) found.set(slug, { place: place ?? { slug, label: area.en }, region: area.region, onMap: Boolean(place) })
  }
  return [...found.values()].map(({ place, region, onMap }) => {
    const slugs = locationsOf(place)
    return {
      slug: place.slug,
      label: place.label,
      region,
      onMap,
      methods: atPlace(file, slugs).flatMap(({ method, mons }) =>
        mons.filter((mon) => mon.id === id).map(({ min, max, chance, area }) => ({
          method, many: chanceDiffers(file, slugs, method, id), min, max, chance, area,
        })),
      ),
    }
  })
}

/** Whether a Pokémon is more common in one area of a place than in another, by a method that can be repeated. */
function chanceDiffers(file, slugs, method, id) {
  if (!REPEATABLE_METHODS.includes(method)) return false
  const tables = byArea(file).filter((table) => table.method === method && slugs.includes(table.area.location))
  return new Set(tables.map(({ mons }) => mons.find((mon) => mon.id === id)?.chance ?? 0)).size > 1
}
