// Addresses of the site. A link is always a path string: a link by route name would not check the game.
import { cartridge, hasTools } from './cartridges'

/**
 * The page of a Pokémon in a game, for a row of the v2 index: the slug of its species, and `?form=` for every form but the
 * default one. `/sun/pokemon/rattata?form=alola`, `/ruby/pokemon/deoxys`.
 */
export function pokemonPath(game, { speciesSlug, form, isDefault }) {
  const path = `/${game}/pokemon/${speciesSlug}`
  return isDefault ? path : `${path}?form=${form}`
}

/** The same page for a name of the v1 index. That is the slug of the species, only Deoxys has its default form in it. */
export function speciesPath(game, v1Name) {
  return `/${game}/pokemon/${v1Name === 'deoxys-normal' ? 'deoxys' : v1Name}`
}

// The games with a map have one region each.
const regionOf = (game) => cartridge(game).regions?.[0]

const GAME_OF_REGION = new Map([['hoenn', 'emerald'], ['kanto', 'firered']])

/** The game whose map shows this region: the `last` one if it does, else Emerald or FireRed; undefined for other regions. */
export function gameOfRegion(region, last = null) {
  return hasTools(last) && regionOf(last) === region ? last : GAME_OF_REGION.get(region)
}

/**
 * The location of the same screen in another game, with the same query. A page without a game (home, settings, 404) gives
 * the Pokédex of that game. The place selected on the map belongs to one region, so it stays only within the region.
 */
export function sameRouteIn(route, game) {
  const { game: from } = route.params
  if (!from) return { path: `/${game}/pokedex` }
  const { place, region, ...query } = route.query
  if (place && regionOf(from) === regionOf(game)) query.place = place
  return { path: `/${[game, ...route.path.split('/').slice(2)].join('/')}`, query }
}
