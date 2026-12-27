// How a Pokémon evolves in a game, from `evolution.edges` of its file: one edge is one way from a species to the next, with
// the games where it works (`since` and `until`, by the `order` of the version groups).
import { cartridge, rulesetOf, vgOrders } from './cartridges'
import { eraRows } from './gameDex'

/**
 * The family of the Pokémon on the page as a tree from its first stage, or null if it does not evolve in this game:
 * `node = { row, how, next: [node] }`. `rows` is the array of loadRows(), `entry` the file of the Pokémon or form; `row` is one
 * of eraRows(), so only Pokémon of the game are in the tree.
 *
 * `how` are the ways from the node before, `[{ key, params, more: [{ key, params }] }]`: any of them does, all of `more`
 * must be true too. The first stage has none. A key is one of `pokemon.evolution` of the texts; in `params` are slugs
 * (`item`, `place`, `move`, `type`, `region`), the `name` of a Pokémon and the number `n`. EvolutionTree.vue makes the words.
 *
 * The tree has one node of the species of the page. Its other forms are among the forms of the page and not here: Pikachu
 * has two ways on in National, the page of the Alolan Raichu shows only its own.
 */
export function evolutionOf({ rows, entry, game }) {
  const slugs = new Set(rows.map(({ slug }) => slug))
  // A colour or a pattern has no row of its own: a blue Flabébé is Flabébé.
  const slugOf = (species, form) => (slugs.has(form) ? form : rows[species - 1].slug)
  const here = new Map(eraRows(rows, game).map((row) => [row.slug, row]))

  const links = new Map() // slug → Map: slug of the next stage → its edges
  const before = new Map() // slug → slug of the stage before
  for (const edge of edgesIn(entry.evolution.edges, game)) {
    const from = slugOf(edge.from, edge.fromForm)
    const to = slugOf(edge.to, edge.toForm)
    if (!here.has(from) || !here.has(to)) continue
    if (!links.has(from)) links.set(from, new Map())
    const next = links.get(from)
    next.set(to, [...(next.get(to) ?? []), edge])
    before.set(to, from)
  }

  const page = stageOf(entry, rows)
  if (!links.has(page) && !before.has(page)) return null

  const { regions } = cartridge(game)
  const { heldItems } = rulesetOf(game)
  const nodeOf = (slug, edges) => ({
    row: here.get(slug),
    how: waysOf(edges, { rows, regions, heldItems }),
    next: [...(links.get(slug) ?? [])]
      .filter(([to]) => to === page || here.get(to).species !== entry.species)
      .map(([to, ways]) => nodeOf(to, ways)),
  })
  let first = page
  while (before.has(first)) first = before.get(first)
  return nodeOf(first, [])
}

/**
 * The edges that work in a game; National has the rules of Scarlet and Violet. An edge of a region replaces the common one
 * between the same Pokémon in the games of that region: in Alola Pikachu only becomes the Alolan Raichu. An edge for a time
 * of day leaves the common one in place: Cubone becomes the Alolan Marowak at night and the ordinary one by day. National has
 * no region of its own and shows both. (The same rule as evolutionsIn() of scripts/v2/evolution.mjs.)
 */
function edgesIn(edges, game) {
  const orders = vgOrders(game) ?? vgOrders('scarlet')
  const { regions } = cartridge(game)
  const valid = edges.filter(({ since, until = Infinity, region }) => (
    since <= orders.at(-1) && until >= orders[0] && (!region || !regions || regions.includes(region))
  ))
  if (!regions) return valid
  const replacing = valid.filter(({ region, timeOfDay }) => region && !timeOfDay)
  return valid.filter((edge) => (
    edge.region || !replacing.some(({ to, fromForm }) => to === edge.to && fromForm === edge.fromForm)
  ))
}

/** The stage that a page belongs to: its own form; for a form of a battle, and for the roaming Gimmighoul, the usual one. */
function stageOf({ slug, species }, rows) {
  const base = slug.replace(/-(mega(-[xyz])?|gmax|zen|blade|hero|roaming)$/, '')
  if (base === slug) return slug
  return rows.find((row) => row.species === species && row.slug.startsWith(base)).slug // aegislash-shield, darmanitan-galar-standard
}

/** The ways of the edges between two Pokémon, each of them once: all colours of Flabébé evolve at the same level. */
function waysOf(edges, context) {
  // Cyndaquil evolves at another level in Hisui. That is told in the games of Hisui, in National the common way is enough.
  const common = edges.filter(({ region }) => !region)
  const ways = (common.length ? common : edges).map((edge) => wayOf(edge, context))
  return [...new Map(ways.map((way) => [JSON.stringify(way), way])).values()]
}

// What has to happen, by the `trigger` of the edge: [key, params].
const TRIGGERS = {
  'level-up': ({ minLevel }) => (minLevel ? ['level', { n: minLevel }] : ['levelUp']),
  'in-battle-level-up': ({ minLevel }) => ['levelInBattle', { n: minLevel }],
  'use-item': ({ item }) => ['item', { item }],
  trade: () => ['trade'],
  shed: () => ['shed'],
  spin: () => ['spin'],
  'use-move': ({ usedMove, minMoveCount }) => ['useMove', { move: usedMove, n: minMoveCount }],
  'strong-style-move': ({ usedMove, minMoveCount }) => ['strongMove', { move: usedMove, n: minMoveCount }],
  'agile-style-move': ({ usedMove, minMoveCount }) => ['agileMove', { move: usedMove, n: minMoveCount }],
  'take-damage': ({ minDamageTaken }) => ['takeDamage', { n: minDamageTaken }],
  'recoil-damage': ({ minDamageTaken }) => ['recoilDamage', { n: minDamageTaken }],
  'three-critical-hits': () => ['criticalHits'],
  'three-defeated-bisharp': () => ['defeatBisharp'],
  'gimmighoul-coins': () => ['coins'],
  'meltan-candies': () => ['candies'],
  'tower-of-darkness': () => ['towerOfDarkness'],
  'tower-of-waters': () => ['towerOfWaters'],
}

// What must be true at that moment, by the field of the edge, in the order of the sentence: [key, params], or null for a
// condition that is not told.
const CONDITIONS = {
  heldItem: (item) => ['holding', { item }],
  tradeSpecies: (id, { rows }) => ['tradeFor', { name: rows[id - 1].name }],
  minHappiness: () => ['friendship'],
  minAffection: (n) => ['affection', { n }],
  minBeauty: (n) => ['beauty', { n }],
  timeOfDay: (time) => [{ day: 'day', night: 'night', dusk: 'dusk', 'full-moon': 'fullMoon' }[time]],
  location: (place) => ['at', { place }],
  nearSpecialRock: () => ['nearRock'],
  knownMove: (move) => ['knowing', { move }],
  knownMoveType: (type) => ['knowingType', { type }],
  partySpecies: (id, { rows }) => ['partySpecies', { name: rows[id - 1].name }],
  partyType: (type) => ['partyType', { type }],
  relativePhysicalStats: (sign) => [{ 1: 'attackHigher', 0: 'attackEqual', '-1': 'attackLower' }[sign]],
  natures: () => ['nature'],
  minSteps: (n) => ['steps', { n }],
  needsOverworldRain: () => ['rain'],
  needsMultiplayer: () => ['multiplayer'],
  turnUpsideDown: () => ['upsideDown'],
  gender: (gender) => [gender],
  // Silcoon and Cascoon stand side by side with the same level; only a rare form needs its number.
  chance: (n) => (n === 50 ? null : ['chance', { n }]),
  expr: () => null, // the arithmetic behind `chance`
  region: (region, { regions }) => (regions ? null : ['region', { region }]), // the game itself says it, National does not
}

const FIELDS = new Set([
  'from', 'to', 'since', 'until', 'fromForm', 'toForm', 'trigger',
  'minLevel', 'item', 'usedMove', 'minMoveCount', 'minDamageTaken', // told by TRIGGERS
  ...Object.keys(CONDITIONS),
])

const part = ([key, params = {}]) => ({ key: `pokemon.evolution.how.${key}`, params })

function wayOf(edge, context) {
  // Where nobody holds an item, in Legends: Arceus, it is used like a stone, without a trade or a level.
  if (edge.heldItem && !context.heldItems) {
    const { heldItem: item, ...rest } = edge
    return wayOf({ ...rest, trigger: 'use-item', item }, context)
  }
  const trigger = TRIGGERS[edge.trigger]
  if (!trigger || Object.keys(edge).some((field) => !FIELDS.has(field))) {
    return { key: 'pokemon.evolution.special', params: {}, more: [] }
  }
  // Which sweet, which turn and for how long: 63 ways to as many colours of one Alcremie.
  const fields = edge.trigger === 'spin' ? [] : Object.keys(CONDITIONS).filter((field) => field in edge)
  const more = fields.map((field) => CONDITIONS[field](edge[field], context)).filter(Boolean).map(part)
  return { ...part(trigger(edge)), more }
}

/**
 * The tree as a flat grid: `{ cols, rows, cells: [{ node, col, row, span, how }] }`. A stage is a column, a Pokémon without a
 * next stage a row; the others stand over the rows of all that comes from them (`span`). `col` and `row` begin with 1.
 */
export function evolutionCells(root) {
  const cells = []
  function place(node, col, row) {
    const cell = { node, col, row, span: 1, how: node.how }
    cells.push(cell)
    let end = row
    for (const next of node.next) end += place(next, col + 1, end)
    cell.span = Math.max(1, end - row)
    return cell.span
  }
  const rows = place(root, 1, 1)
  return { cols: Math.max(...cells.map(({ col }) => col)), rows, cells }
}
