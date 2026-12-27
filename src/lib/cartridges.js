// The games that the site can be the Pokédex of: 38 cartridges and National (all generations), and the rules of each.
// `game` is always the slug of a cartridge, as in the address. The list is a part of the bundle: the router, the header and
// the home page need it before any data is loaded.
import games from '../data/v2/games.json'

/** By generation, National last. National has no `short`, `platform`, `regions` and `versions`. */
export const CARTRIDGES = games.cartridges
export const GAME_SLUGS = CARTRIDGES.map(({ slug }) => slug)
/** The games with a map, moves, bosses, EV training, comparison and a team: ruby, sapphire, emerald, firered, leafgreen. */
export const GEN3_GAMES = CARTRIDGES.filter(({ gen }) => gen === 3).map(({ slug }) => slug)

const bySlug = new Map(CARTRIDGES.map((entry) => [entry.slug, entry]))

/** The cartridge with this slug, or undefined. */
export const cartridge = (slug) => bySlug.get(slug)
export const isGame = (slug) => bySlug.has(slug)
export const hasTools = (slug) => GEN3_GAMES.includes(slug)

/** The rules of a game: `typeChart`, `stats`, `abilities`… National has those of Scarlet and Violet. */
export function rulesetOf(game) {
  const { vg } = cartridge(game)
  return games.rulesets[games.versionGroups.find(({ slug }) => slug === vg).ruleset]
}

/**
 * The `order` of the version groups of a game, its own first, then its DLC: a Pokémon is in the game if `avail` has the bit
 * of any of them. Null for National: it has every Pokémon.
 */
export function vgOrders(game) {
  if (game === 'national') return null
  const { vg } = cartridge(game)
  return games.versionGroups.filter(({ slug, dlcOf }) => slug === vg || dlcOf === vg).map(({ order }) => order)
}
