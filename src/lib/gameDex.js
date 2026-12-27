// The Pokédex of a game from the v2 data: which Pokémon it has, with the types and stats of its era, and in what order.
// `rows` is always the array of loadRows(), `game` the slug of a cartridge.
import games from '../data/v2/games.json'
import { cartridge, vgOrders } from './cartridges'

// `avail` has a bit for each of the 32 version groups; it is read by division, because `&` works with signed numbers.
const isIn = (row, order) => Math.floor(row.avail / 2 ** (order - 1)) % 2 === 1

// Past values are [last generation, ...values], the oldest first.
const inEra = (past, gen) => past?.find(([until]) => gen <= until)?.slice(1)

const cache = new WeakMap() // rows → Map: game → its rows

/**
 * The rows of a game with the values it shows: `types` as slugs, `stats` in the order of the game (in Generation I five:
 * hp, atk, def, special, spe) and `bst`; `latest` is the row of loadRows(). National has every row. The same array every
 * time for the same game.
 */
export function eraRows(rows, game) {
  if (!cache.has(rows)) cache.set(rows, new Map())
  const byGame = cache.get(rows)
  if (!byGame.has(game)) byGame.set(game, buildEraRows(rows, game))
  return byGame.get(game)
}

function buildEraRows(rows, game) {
  const { gen } = cartridge(game)
  const orders = vgOrders(game)
  const own = orders?.[0]
  const inGame = orders ? rows.filter((row) => orders.some((order) => isIn(row, order))) : rows
  return inGame.map((row) => {
    const { t, s, v } = row.past ?? {} // types and stats of older generations, stats of single version groups
    const types = inEra(t, gen) ?? row.types
    const stats = v?.find(([order]) => order === own)?.slice(1) ?? inEra(s, gen) ?? row.stats
    const bst = stats.reduce((sum, value) => sum + value, 0)
    return { ...row, types: types.map((i) => games.types[i]), stats, bst, latest: row }
  })
}

/**
 * The cards of a dex, `[{ number, row }]`. `list` is the array of eraRows(), `dexFile` that of loadDex(); null = everything
 * in the game, by National number. One card per species; with `forms` its other forms follow it.
 */
export function dexList(list, game, dexFile, { forms = false } = {}) {
  const bySpecies = new Map()
  for (const row of list) {
    if (bySpecies.has(row.species)) bySpecies.get(row.species).push(row)
    else bySpecies.set(row.species, [row])
  }
  const order = dexFile ?? [...bySpecies.keys()].sort((a, b) => a - b).map((species) => [species, species])
  return order.flatMap(([species, number]) => {
    const own = bySpecies.get(species)
    if (!own) return []
    const main = mainForm(own, game)
    const cards = forms ? [main, ...distinctForms(own).filter((row) => row !== main)] : [main]
    return cards.map((row) => ({ number, row }))
  })
}

/** The form on the card of a species: that of the game's region, else the default one, else the first the game has. */
function mainForm(forms, game) {
  // The data know only the pair: FireRed has the Attack Forme, LeafGreen the Defense Forme.
  const deoxys = game === 'leafgreen' && forms.find(({ slug }) => slug === 'deoxys-defense')
  if (deoxys) return deoxys
  const { regions = [] } = cartridge(game)
  const isRegional = ({ form }) => regions.some((region) => form === region || form?.startsWith(`${region}-`))
  return distinctForms(forms).find(isRegional) ?? forms.find(({ isDefault }) => isDefault) ?? forms[0]
}

/**
 * The forms of a species without those that only look different (caps, totems, colours). Gigantamax forms always stay.
 * The values of the latest games decide: in Generation IV all forms of Rotom are electric and ghost with the same stats.
 */
function distinctForms(forms) {
  const kept = new Map()
  for (const row of [...forms].sort((a, b) => b.isDefault - a.isDefault || a.slug.length - b.slug.length || a.id - b.id)) {
    const key = row.slug.endsWith('-gmax') ? row.slug : `${row.latest.types} ${row.latest.stats}`
    if (!kept.has(key)) kept.set(key, row)
  }
  return [...kept.values()].sort((a, b) => a.id - b.id)
}

/**
 * The Pokémon of an address made by pokemonPath(): `{ row }`, the same object as in eraRows(); `{ notInGame: row }` with
 * its National row; null if there is no such species. Without a `form` that the game has it is the default form, or the
 * one on the card if the game has no default form.
 */
export function pickRow(rows, game, speciesSlug, form) {
  const row = findForm(rows, game, speciesSlug, form)
  if (row) return { row }
  const notInGame = findForm(rows, 'national', speciesSlug, form)
  return notInGame ? { notInGame } : null
}

function findForm(rows, game, speciesSlug, form) {
  const forms = eraRows(rows, game).filter((row) => row.speciesSlug === speciesSlug)
  if (!forms.length) return null
  return forms.find((row) => row.form === form) ?? forms.find(({ isDefault }) => isDefault) ?? mainForm(forms, game)
}

/**
 * The abilities of a Pokémon in a game, `[{ slug, slot, hidden }]`; `entry` is the file of loadEntry(). Whether the game has
 * abilities at all is said by its ruleset.
 */
export function eraAbilities({ abilities, abilitiesPast }, game) {
  const { gen } = cartridge(game)
  return abilitiesPast?.find(({ until }) => gen <= until)?.abilities ?? abilities
}

/** How many Pokémon the dex has that a game opens with; National has all of them. */
export function dexSize(game) {
  const { defaultDex } = cartridge(game)
  return games.dexes.find(({ slug }) => slug === defaultDex).size
}

// The games up to Generation IV write names and the words of the game in capitals: "POKéMON", "SHELLDER", "a POKé BALL".
const IN_CAPITALS = /[A-Z][A-Zé]+(?:[’']D)?/g
const ABBREVIATIONS = ['AI', 'CD', 'DNA', 'HP', 'IQ', 'KO', 'MPH', 'PSI', 'TV', 'UB', 'UFO']

/**
 * The Pokédex text of a Pokémon in a game, `{ from, text }`: its own, or that of the closest game that has one, `from`. Words in
 * capitals are written as everywhere else. `entry` is the file of loadEntry().
 */
export function flavorOf({ flavor }, game) {
  const from = cartridge(game).flavorOrder.find((version) => flavor[version])
  const text = flavor[from]
    .replace(IN_CAPITALS, (word) => (ABBREVIATIONS.includes(word) ? word : word[0] + word.slice(1).toLowerCase()))
    .replaceAll('Pokemon', 'Pokémon')
  return { from, text }
}

/** The name of a regional dex of a game: its region, or `dex.<slug>` where the game has several. National has none. */
export function dexLabel(game, dexSlug, t) {
  const { dexes, regions } = cartridge(game)
  if (dexes.length > 1) return t(`dex.${dexSlug.replace(/^(original|updated)-/, '')}`)
  return games.regions.find(({ slug }) => slug === regions[0]).en
}
