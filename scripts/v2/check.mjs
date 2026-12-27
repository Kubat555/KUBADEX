// The `check` phase: compares the finished public/data/v2, src/data/v2 and public/media/v2 with what is known about the
// games. The expected numbers belong to the pins in sources.mjs: with other pins some of them have to change too.
import fs from 'node:fs/promises'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { gzipSync } from 'node:zlib'
import { loadCsv } from './csv.mjs'
import { writeFileAtomic } from './lib/cache.mjs'
import { listFiles } from './lib/files.mjs'
import { BuildError, log } from './lib/log.mjs'
import { loadManual } from './lib/manual.mjs'
import { CACHE, COVER_SOURCES, MANUAL_DIR, OUT_COVERS, OUT_DATA, OUT_MEDIA, ROOT } from './lib/paths.mjs'
import { sharp } from './media/encode.mjs'
import { loadOutput } from './output.mjs'
import { buildReport } from './report.mjs'
import { SPRITE_SETS } from './sources.mjs'

// Version groups with files of their own: species in the game, species with a learnset, moves taught by a machine (with
// those of the DLC), species with an English Pokédex text in each cartridge.
const GAMES = {
  'red-blue': { species: 151, learners: 151, machines: 55, texts: 151 },
  yellow: { species: 151, learners: 151, machines: 55, texts: 151 },
  'gold-silver': { species: 251, learners: 251, machines: 57, texts: 251 },
  crystal: { species: 251, learners: 251, machines: 57, texts: 251 },
  'ruby-sapphire': { species: 386, learners: 386, machines: 58, texts: 386 },
  emerald: { species: 386, learners: 386, machines: 58, texts: 386 },
  'firered-leafgreen': { species: 386, learners: 386, machines: 58, texts: 386 },
  'diamond-pearl': { species: 493, learners: 493, machines: 100, texts: 493 },
  platinum: { species: 493, learners: 493, machines: 100, texts: 493 },
  'heartgold-soulsilver': { species: 493, learners: 493, machines: 100, texts: 493 },
  'black-white': { species: 649, learners: 649, machines: 101, texts: 649 },
  'black-2-white-2': { species: 649, learners: 649, machines: 101, texts: 649 },
  'x-y': { species: 721, learners: 721, machines: 105, texts: 721 },
  'omega-ruby-alpha-sapphire': { species: 721, learners: 721, machines: 107, texts: 721 },
  'sun-moon': { species: 802, learners: 802, machines: 100, texts: 302 },
  'ultra-sun-ultra-moon': { species: 807, learners: 807, machines: 100, texts: 403 },
  'lets-go-pikachu-lets-go-eevee': { species: 153, learners: 153, machines: 60, texts: 153 },
  'sword-shield': { species: 664, learners: 664, machines: 200, texts: 609 },
  'brilliant-diamond-shining-pearl': { species: 488, learners: 488, machines: 100, texts: 0 },
  'legends-arceus': { species: 242, learners: 241, machines: 0, texts: 241 },
  'scarlet-violet': { species: 733, learners: 733, machines: 229, texts: 120 },
  'legends-za': { species: 232, learners: 232, machines: 160, texts: 0 },
  'mega-dimension': { species: 132, learners: 132, machines: 160 },
}
const SPECIES_IN_ZA_WITH_DLC = 364

// Version groups without a place in the game selector.
const LEFT_OUT = ['red-green-japan', 'blue-japan', 'colosseum', 'xd', 'champions']

const NO_ENCOUNTERS = ['brilliant-diamond', 'shining-pearl', 'legends-arceus', 'scarlet', 'violet', 'legends-za']

const DEX_SIZES = {
  national: 1025,
  kanto: 151,
  'original-johto': 251,
  hoenn: 202,
  'original-sinnoh': 151,
  'extended-sinnoh': 210,
  'updated-johto': 256,
  'original-unova': 156,
  'updated-unova': 301,
  'kalos-central': 153,
  'kalos-coastal': 153,
  'kalos-mountain': 151,
  'updated-hoenn': 211,
  'original-alola': 302,
  'original-melemele': 120,
  'original-akala': 130,
  'original-ulaula': 130,
  'original-poni': 100,
  'updated-alola': 403,
  'updated-melemele': 150,
  'updated-akala': 160,
  'updated-ulaula': 160,
  'updated-poni': 130,
  'letsgo-kanto': 153,
  galar: 400,
  'isle-of-armor': 211,
  'crown-tundra': 210,
  hisui: 242,
  paldea: 400,
  kitakami: 200,
  blueberry: 243,
  'lumiose-city': 232,
  hyperspace: 132,
}
const DEXES_FROM_ZERO = ['original-unova', 'updated-unova']
// Species of several dexes together.
const DEX_UNIONS = [
  [['kalos-central', 'kalos-coastal', 'kalos-mountain'], 457],
  [['galar', 'isle-of-armor', 'crown-tundra'], 584],
  [['paldea', 'kitakami', 'blueberry'], 664],
  [['lumiose-city', 'hyperspace'], 364],
]

// Types and cells that are not ×1.
const TYPE_CHARTS = { gen1: [15, 82], 'gen2-5': [17, 110], 'gen6+': [18, 120] }

// Files of i18n/ru that come from the committed snapshot → number of entries.
const RU_SIZES = { names: 1023, genus: 1031, types: 18, regions: 10, 'moves-hint': 324, 'items-hint': 41 }
const RU_EFFECTS = ['move-effects', 'ability-effects']

// Values that changed between the games: every game has those of its own time.
const MOVE_SAMPLES = [
  ['tackle', 'emerald', { power: 35, accuracy: 95 }],
  ['tackle', 'black-white', { power: 50, accuracy: 100 }],
  ['tackle', 'sword-shield', { power: 40, accuracy: 100 }],
  ['rest', 'emerald', { pp: 10 }],
  ['rest', 'scarlet-violet', { pp: 5 }],
  ['recover', 'emerald', { pp: 20 }],
  ['recover', 'x-y', { pp: 10 }],
  ['recover', 'scarlet-violet', { pp: 5 }],
  ['quick-attack', 'scarlet-violet', { power: 40 }],
  ['quick-attack', 'legends-za', { power: 30 }],
  ['growth', 'legends-za', { type: 'grass' }],
  ['bite', 'red-blue', { type: 'normal' }],
  ['curse', 'gold-silver', { type: 'unknown' }],
  ['curse', 'black-white', { type: 'ghost' }],
]
const STATUS = 2 // `category` of a move
const POKEMON_SAMPLES = [
  ['gengar', 'emerald', { abilities: ['levitate'] }],
  ['gengar', 'scarlet-violet', { abilities: ['cursed-body'] }],
  ['clefairy', 'emerald', { types: ['normal'] }],
  ['clefairy', 'x-y', { types: ['fairy'] }],
  ['pidgeot', 'red-blue', { hp: 83, atk: 80, def: 75, special: 70, spe: 91 }],
  ['pidgeot', 'emerald', { spe: 91, abilities: ['keen-eye'] }],
  ['pidgeot', 'x-y', { spe: 101 }],
  ['cryogonal', 'x-y', { hp: 70, atk: 50, def: 30 }],
  ['kleavor', 'legends-arceus', { atk: 135, spd: 70 }],
  ['kleavor', 'scarlet-violet', { atk: 135, spd: 70 }],
  ['medicham', 'legends-za', { atk: 84 }],
  ['medicham', 'scarlet-violet', { atk: 60 }],
]
// Abilities came with Generation III, hidden ones with Generation V.
const GENS_WITHOUT_HIDDEN_ABILITIES = [3, 4]

// Cartridge, from, to: the number of ways to evolve and what some of them must have; undefined = the key must be absent.
const EVOLUTION_SAMPLES = [
  ['scarlet', 'voltorb', 'electrode', 2, [{ minLevel: 30, toForm: undefined }]],
  ['scarlet', 'rattata', 'raticate', 2, [{ minLevel: 20, toForm: undefined }]],
  ['scarlet', 'applin', 'dipplin', 1, [{ item: 'syrupy-apple' }]],
  ['scarlet', 'feebas', 'milotic', 1, [{ trigger: 'trade', heldItem: 'prism-scale' }]],
  ['sun', 'rattata', 'raticate', 2, []],
  ['sun', 'pikachu', 'raichu', 1, [{ toForm: 'raichu-alola' }]],
  ['sun', 'cubone', 'marowak', 2, []],
  ['legends-arceus', 'cyndaquil', 'quilava', 1, [{ minLevel: 17 }]],
  ['legends-arceus', 'quilava', 'typhlosion', 1, [{ toForm: 'typhlosion-hisui' }]],
  ['sword', 'koffing', 'weezing', 1, [{ toForm: 'weezing-galar' }]],
  ['sword', 'kubfu', 'urshifu', 2, [{ trigger: 'tower-of-darkness' }, { trigger: 'tower-of-waters' }]],
  ['crystal', 'golbat', 'crobat', 1, [{ minHappiness: 220 }]],
  ['platinum', 'riolu', 'lucario', 1, [{ minHappiness: 220, timeOfDay: 'day' }]],
  ['ultra-moon', 'type-null', 'silvally', 1, [{ minHappiness: 220 }]],
  ['sword', 'golbat', 'crobat', 1, [{ minHappiness: 160 }]],
  ['violet', 'riolu', 'lucario', 1, [{ minHappiness: 160, timeOfDay: 'day' }]],
]

const MAX_INDEX_GZIP = 60_000
const MAX_FILE = 1_000_000
const MAX_PUBLIC_FILES = 10_000

/** Runs every check, writes scripts/.cache/v2/report.md, then fails if something is wrong. `sources`: result of ensure(). */
export async function checkBuild(sources) {
  const out = await loadOutput()
  const checks = createChecks()

  await checkCounts(checks, out)
  await checkCatalogue(checks, out)
  checkDexes(checks, out)
  checkGames(checks, out)
  await checkDebuts(checks, out)
  checkEncounters(checks, out)
  await checkTypeCharts(checks, out)
  await checkCorrections(checks, out)
  checkRussian(checks, out)
  checkEras(checks, out)
  checkHiddenAbilities(checks, out)
  await checkEvolutions(checks, out)
  checkEffects(checks, out)
  await checkMedia(checks, out)
  await checkCovers(checks, out)
  const size = await checkBudgets(checks)

  const file = path.join(CACHE, 'report.md')
  await writeFileAtomic(file, await buildReport({ out, checks, size, sources }))
  log(`  checks: ${checks.count}, errors: ${checks.errors.length}`)
  log(`  report: ${path.relative(ROOT, file)}`)
  if (checks.errors.length) {
    throw new BuildError(`The build has errors:\n${checks.errors.map((error) => `  - ${error}`).join('\n')}`)
  }
}

/** Collects the results, so that one run shows everything that is wrong. */
function createChecks() {
  const checks = {
    count: 0,
    errors: [],
    /** `error`: what is wrong if the test fails. */
    ok(error, test) {
      checks.count++
      if (!test) checks.errors.push(error)
    },
    equal(what, actual, expected) {
      const show = (value) => JSON.stringify(value) ?? 'nothing'
      checks.ok(`${what}: ${show(actual)}, expected ${show(expected)}`, isDeepStrictEqual(actual, expected))
    },
    /** Two lists with the same members, in any order. */
    same(what, actual, expected) {
      const missing = expected.filter((item) => !actual.includes(item))
      const extra = actual.filter((item, i) => !expected.includes(item) || actual.indexOf(item) !== i)
      checks.none(what, [...missing.map((item) => `no ${item}`), ...extra.map((item) => `extra ${item}`)])
    },
    /** `found`: the places where a rule is broken. */
    none(what, found) {
      const more = found.length > 10 ? ` and ${found.length - 10} more` : ''
      checks.ok(`${what}: ${found.slice(0, 10).join(', ')}${more}`, !found.length)
    },
  }
  return checks
}

// --- the data is complete ---

async function checkCounts(checks, { index, pokemon, dex, defaultOf }) {
  const rows = async (table) => (await loadCsv(table)).rows.length
  checks.equal('species in PokéAPI', await rows('pokemon_species'), 1025)
  checks.equal('Pokémon in PokéAPI', await rows('pokemon'), 1351)
  checks.equal('forms in PokéAPI', await rows('pokemon_forms'), 1579)

  checks.equal('files in pokemon/', pokemon.size, 1351)
  checks.equal('default Pokémon', defaultOf.size, 1025)
  checks.equal('forms in the files', [...defaultOf.values()].flatMap(({ forms }) => forms).length, 1579)
  checks.same('index.json', index.map((row) => row.slug), [...pokemon.keys()])
  const moved = dex.get('national').filter(([species, number]) => species !== number)
  checks.none('National numbers that are not the species id', moved.map(([species]) => species))
}

/** Every game of PokéAPI is in the selector, a DLC of such a game, or left out on purpose. */
async function checkCatalogue(checks, { meta, games }) {
  const { rows: vgs, byId } = await loadCsv('version_groups')
  const { rows: versions } = await loadCsv('versions')
  checks.equal('version groups in PokéAPI', vgs.length, 32)
  checks.equal('versions in PokéAPI', versions.length, 53)

  const cartridges = meta.cartridges.filter((cartridge) => cartridge.versions)
  checks.equal('cartridges, National not counted', [cartridges.length, meta.cartridges.length], [38, 39])
  const base = new Set(cartridges.map((cartridge) => cartridge.vg))
  const dlc = meta.versionGroups.filter((vg) => vg.dlcOf).map((vg) => vg.slug)
  checks.equal('version groups: base games and DLC', [base.size, dlc.length], [22, 5])
  checks.same('version groups by kind', [...base, ...dlc, ...LEFT_OUT], vgs.map((vg) => vg.identifier))

  const listed = cartridges.flatMap((cartridge) => cartridge.versions)
  const expected = versions.filter((version) => !LEFT_OUT.includes(byId.get(version.version_group_id).identifier))
  checks.same('versions of the cartridges', listed, expected.map((version) => version.identifier))

  const slugsOf = (list) => list.map((cartridge) => cartridge.slug)
  checks.equal('cartridges in src/data/v2/games.json', slugsOf(games.cartridges), slugsOf(meta.cartridges))
  checks.none('cartridges without a name in games.json', slugsOf(games.cartridges.filter((cartridge) => !cartridge.name)))

  const sets = new Set(meta.cartridges.map((cartridge) => cartridge.spriteSet))
  checks.same('sprite sets of the cartridges and in sources.mjs', [...sets], Object.keys(SPRITE_SETS))
}

function checkDexes(checks, { meta, dex }) {
  checks.same('files in dex/', [...dex.keys()], Object.keys(DEX_SIZES))
  const sizeInMeta = new Map(meta.dexes.map(({ slug, size }) => [slug, size]))
  for (const [slug, size] of Object.entries(DEX_SIZES)) {
    const entries = dex.get(slug) ?? []
    checks.equal(`${slug}: size in the file and in meta.json`, [entries.length, sizeInMeta.get(slug)], [size, size])
    const first = DEXES_FROM_ZERO.includes(slug) ? 0 : 1
    checks.ok(`${slug}: the numbers do not go from ${first} without gaps`, entries.every(([, number], i) => number === first + i))
  }
  for (const [slugs, size] of DEX_UNIONS) {
    const species = new Set(slugs.flatMap((slug) => dex.get(slug) ?? []).map(([id]) => id))
    checks.equal(`species in ${slugs.join(' + ')}`, species.size, size)
  }
}

function checkGames(checks, { meta, index, moves, learners, locations, pokemon, defaultOf, isIn, speciesIn }) {
  const vgs = Object.keys(GAMES)
  checks.same('files in moves/', [...moves.keys()], vgs)
  checks.same('files in learners/', [...learners.keys()], vgs)
  const speciesOf = new Map(index.map((row) => [row.id, row.species]))
  for (const [vg, { species, learners: withLearnset, machines }] of Object.entries(GAMES)) {
    const learning = Object.values(learners.get(vg) ?? {}).flatMap((rows) => rows.map(([id]) => speciesOf.get(id)))
    const taught = [...(moves.get(vg)?.values() ?? [])].filter((move) => move.tm)
    const actual = { species: speciesIn([vg]).size, learners: new Set(learning).size, machines: taught.length }
    checks.equal(vg, actual, { species, learners: withLearnset, machines })
  }
  checks.equal('species in Legends: Z-A with its DLC', speciesIn(['legends-za', 'mega-dimension']).size, SPECIES_IN_ZA_WITH_DLC)

  const others = meta.versionGroups.filter((vg) => !(vg.slug in GAMES))
  const wrong = others.flatMap((vg) => index.filter((row) => isIn(row, vg.slug)).map((row) => `${row.slug} in ${vg.slug}`))
  checks.none('available in a version group without files', wrong)

  const cartridges = meta.cartridges.filter((cartridge) => cartridge.versions)
  checks.same('files in locations/', [...locations.keys()], cartridges.map((cartridge) => cartridge.slug))
  const all = [...pokemon.values()]
  for (const { slug, vg } of cartridges) {
    const withText = new Set(all.filter((entry) => entry.flavor[slug]).map((entry) => entry.species))
    checks.equal(`${slug}: species with a Pokédex text`, withText.size, GAMES[vg].texts)
  }

  const learning = new Set(all.filter((entry) => Object.keys(entry.learn).length).map((entry) => entry.species))
  const defaults = [...defaultOf.values()]
  checks.none('species without a learnset', defaults.filter((entry) => !learning.has(entry.species)).map((entry) => entry.slug))
  const textless = defaults.filter((entry) => !Object.keys(entry.flavor).length)
  checks.none('species without a Pokédex text', textless.map((entry) => entry.slug))
}

/** Every form, cosmetic ones included, is in the game that introduced it; a form of a DLC is in the base game. */
async function checkDebuts(checks, { meta, index, isIn }) {
  const { byId: vgs } = await loadCsv('version_groups')
  const dlcOf = new Map(meta.versionGroups.map((vg) => [vg.slug, vg.dlcOf]))
  const rowOf = new Map(index.map((row) => [row.id, row]))
  const lost = (await loadCsv('pokemon_forms')).rows.flatMap((form) => {
    const debut = vgs.get(form.introduced_in_version_group_id).identifier
    // Mega Dimension has a bit of its own in `avail`, the other DLC have not.
    const games = [debut, dlcOf.get(debut)].filter(Boolean)
    const row = rowOf.get(form.pokemon_id)
    const isThere = LEFT_OUT.includes(debut) || (row && games.some((vg) => isIn(row, vg)))
    return isThere ? [] : [`${form.identifier} in ${debut}`]
  })
  checks.none('a form is not in the game that introduced it', lost)
}

function checkEncounters(checks, { locations }) {
  const empty = [...locations].filter(([, { enc }]) => !enc.length).map(([version]) => version)
  checks.same('cartridges without encounters', empty, NO_ENCOUNTERS)
}

async function checkTypeCharts(checks, { meta }) {
  const sizes = Object.entries(meta.typeCharts).map(([era, { types, chart }]) => {
    return [era, [types.length, Object.values(chart).flatMap(Object.keys).length]]
  })
  checks.equal('type charts, types and cells', Object.fromEntries(sizes), TYPE_CHARTS)
  checks.equal('type_efficacy in PokéAPI', (await loadCsv('type_efficacy')).rows.length, 18 * 18)
}

// --- the manual tables are applied ---

async function checkCorrections(checks, out) {
  const { index, moves, pokemon, orderOf, isIn, pokemonIn } = out
  await checkVgNames(checks, out)

  const changes = await loadManual('move-changes')
  checks.equal('rows of move-changes.json', changes.length, 46)
  const vgs = [...moves.keys()].sort((a, b) => orderOf(a) - orderOf(b))
  for (const { move, vg, field, old } of changes) {
    const before = vgs.findLast((slug) => orderOf(slug) < orderOf(vg))
    checks.equal(`${move}, ${field} in ${before}`, moves.get(before)?.get(move)?.[field], old)
    checks.ok(`${move}, ${field} in ${vg}: still ${old}`, moves.get(vg)?.get(move)?.[field] !== old)
  }
  const overrides = await loadManual('move-overrides-za')
  checks.equal('rows of move-overrides-za.json', overrides.length, 8)
  for (const { move, vgs, field, value } of overrides) {
    for (const vg of vgs) checks.equal(`${move}, ${field} in ${vg}`, moves.get(vg)?.get(move)?.[field], value)
  }

  // The other rows of the table are in POKEMON_SAMPLES.
  const variants = (await loadManual('stat-fixes')).filter((fix) => fix.statsBy)
  checks.equal('Pokémon with other stats in Legends: Z-A', variants.length, 5)
  for (const { pokemon: slug, statsBy } of variants) {
    for (const vg of statsBy.vgs) checkValues(checks, `${slug} in ${vg}`, pokemonIn(slug, vg), statsBy.stats)
  }
  // The grid has only the index, the page of a Pokémon its file: both must show the same.
  const inFile = ({ statsBy = [] }) => statsBy.flatMap(({ vgs, stats }) => vgs.map((vg) => [orderOf(vg), ...stats]))
  const differing = index.filter(({ slug, past }) => !isDeepStrictEqual(past?.v ?? [], inFile(pokemon.get(slug) ?? {})))
  checks.none('`past.v` in index.json is not `statsBy` of the file', differing.map((row) => row.slug))

  const megas = Object.entries(await loadManual('megas-za'))
  const from = (source) => megas.filter(([, value]) => value === source).length
  checks.equal('new Megas of Legends: Z-A and of Mega Dimension', [from('za'), from('md')], [26, 23])
  const rowOf = new Map(index.map((row) => [row.slug, row]))
  for (const [slug, source] of megas) {
    const bits = ['legends-za', 'mega-dimension'].map((vg) => rowOf.has(slug) && isIn(rowOf.get(slug), vg))
    checks.equal(`${slug} in Legends: Z-A and in Mega Dimension`, bits, [source === 'za', source === 'md'])
  }

  checkYields(checks, out, new Set(megas.map(([slug]) => slug)))
}

/** The sources have no yields of the new Megas, so theirs are empty. */
function checkYields(checks, { pokemon }, newMegas) {
  const isYield = (ev) => ev.length === 6 && ev.some((n) => n > 0) && ev.every((n) => n >= 0)
  const broken = [...pokemon.values()].filter(({ slug, baseExp, baseExpBy = [], evYield, evYieldBy = [] }) => {
    if (newMegas.has(slug)) return baseExp.length || evYield.length
    const exp = [...baseExp.map(([, n]) => n), ...baseExpBy.map(({ n }) => n)]
    const evs = [...evYield.map(([, ev]) => ev), ...evYieldBy.map(({ ev }) => ev)]
    return !baseExp.length || !evYield.length || exp.some((n) => !(n > 0)) || !evs.every(isYield)
  })
  checks.none('broken base experience or EV yield', broken.map((entry) => entry.slug))
}

/** A misspelt version group in a manual table would change nothing and say nothing. */
async function checkVgNames(checks, { orderOf }) {
  const unknown = []
  const visit = (value, file, key) => {
    if (value === null) return
    if (typeof value === 'object') {
      for (const [name, item] of Object.entries(value)) visit(item, file, Array.isArray(value) ? key : name)
    } else if ((key === 'vg' || key === 'vgs') && !orderOf(value)) unknown.push(`"${value}" in ${file}`)
  }
  for (const { file } of await listFiles(MANUAL_DIR)) {
    if (file.endsWith('.json')) visit(await loadManual(file.slice(0, -'.json'.length)), file)
  }
  checks.none('unknown version groups in the manual tables', unknown)
}

function checkRussian(checks, { meta, en, ru }) {
  const sizes = Object.keys(RU_SIZES).map((name) => [name, Object.keys(ru.get(name) ?? {}).length])
  checks.equal('entries in i18n/ru', Object.fromEntries(sizes), RU_SIZES)

  const names = ru.get('names') ?? {}
  const unnamed = Object.keys(en.get('names')).filter((id) => !names[id])
  checks.equal('species without a Russian name', unnamed, ['1009', '1010'])
  const latin = Object.values(names).filter((name) => /[a-z]/i.test(name))
  checks.equal('Russian names with Latin letters', latin, ['Поригон-Z'])
  const categories = Object.keys(ru.get('genus') ?? {}).filter((key) => /^\d+$/.test(key))
  checks.same('species with a Russian category', categories, Array.from({ length: 1008 }, (_, i) => String(i + 1)))
  checks.same('Russian types', Object.keys(ru.get('types') ?? {}), meta.types.slice(0, 18))
  checks.equal('regions with a Russian name in meta.json', meta.regions.filter((region) => region.ru).length, 10)

  for (const name of RU_EFFECTS) {
    checks.same(`keys of i18n/ru/${name}.json`, Object.keys(ru.get(name) ?? {}), Object.keys(en.get(name)))
  }
}

// --- every game has the values of its own time ---

function checkEras(checks, { moves, pokemonIn }) {
  for (const [move, vg, expected] of MOVE_SAMPLES) checkValues(checks, `${move} in ${vg}`, moves.get(vg)?.get(move), expected)
  for (const [vg, list] of moves) checks.equal(`growl in ${vg}, category`, list.get('growl')?.category, STATUS)
  for (const [slug, vg, expected] of POKEMON_SAMPLES) checkValues(checks, `${slug} in ${vg}`, pokemonIn(slug, vg), expected)
}

function checkHiddenAbilities(checks, { meta, index, isIn, pokemonIn }) {
  const early = meta.versionGroups.filter((vg) => GENS_WITHOUT_HIDDEN_ABILITIES.includes(vg.gen))
  const wrong = early.flatMap(({ slug: vg }) =>
    index
      .filter((row) => isIn(row, vg) && pokemonIn(row.slug, vg)?.hiddenAbility)
      .map((row) => `${row.slug} in ${vg}`),
  )
  checks.none('a hidden ability before Generation V', wrong)
}

/** Compares only the keys of `expected`. */
function checkValues(checks, what, actual, expected) {
  checks.equal(what, Object.fromEntries(Object.keys(expected).map((key) => [key, actual?.[key]])), expected)
}

async function checkEvolutions(checks, { meta, waysIn, vgsOf, speciesIn }) {
  const { rows: allSpecies } = await loadCsv('pokemon_species')
  const idOf = new Map(allSpecies.map((species) => [species.identifier, species.id]))
  const cartridges = meta.cartridges.filter((cartridge) => cartridge.versions)

  for (const [slug, from, to, count, expected] of EVOLUTION_SAMPLES) {
    const cartridge = cartridges.find((entry) => entry.slug === slug)
    const ways = waysIn(cartridge, idOf.get(from), idOf.get(to))
    checks.equal(`ways from ${from} to ${to} in ${slug}`, ways.length, count)
    for (const conditions of expected) {
      const found = ways.some((edge) => Object.entries(conditions).every(([key, value]) => edge[key] === value))
      checks.ok(`${from} to ${to} in ${slug}: no way with ${JSON.stringify(conditions)}`, found)
    }
  }

  const lost = cartridges.flatMap((cartridge) => {
    const here = speciesIn(vgsOf(cartridge))
    return allSpecies
      .filter(({ id, evolves_from_species_id: from }) => here.has(id) && here.has(from) && !waysIn(cartridge, from, id).length)
      .map((species) => `${species.identifier} in ${cartridge.slug}`)
  })
  checks.none('no way to evolve, although both Pokémon are in the game', lost)
}

function checkEffects(checks, { moves, en, orderOf }) {
  const texts = en.get('move-effects')
  const missing = new Set()
  const late = new Set()
  for (const [vg, list] of moves) {
    for (const { effect, notes } of list.values()) {
      for (const key of [effect, ...notes]) if (key !== null && !texts[key]) missing.add(`${key} (${vg})`)
      for (const key of notes) if (orderOf(vg) >= orderOf(key.split('@')[1])) late.add(`${key} in ${vg}`)
    }
  }
  checks.none('effects without a text in text/en/move-effects.json', [...missing])
  checks.none('a note about older games in a game that is not older', [...late])
}

// --- pictures and cries ---

/**
 * Every Pokémon of a game has a picture and a cry at the address that the site asks for, without a search in other places:
 * the picture is a frame of the sprite set of the game, or home/<slug>.avif if that set is HOME.
 */
async function checkMedia(checks, { meta, index, rowsOf }) {
  const files = new Set((await listFiles(OUT_MEDIA)).map(({ file }) => file))
  checks.ok('no public/media/v2: pictures and cries are not checked, run the media phase', files.size)
  if (!files.size) return

  const sets = new Map()
  for (const file of files) {
    if (path.dirname(file) !== 'sets') continue
    sets.set(path.basename(file, '.json'), JSON.parse(await fs.readFile(path.join(OUT_MEDIA, file), 'utf8')))
  }
  const names = Object.entries(SPRITE_SETS).flatMap(([set, { shiny }]) => (shiny ? [set, `${set}-shiny`] : [set]))
  checks.same('files in sets/', [...sets.keys()], names.filter((name) => name !== 'home'))
  await checkSheets(checks, files, sets)

  const pictureless = ['art', 'home'].flatMap((folder) =>
    index.map(({ slug }) => `${folder}/${slug}.avif`).filter((file) => !files.has(file)),
  )
  checks.none('a Pokémon without artwork or a HOME picture', pictureless)

  const pairs = meta.cartridges.flatMap((cartridge) => rowsOf(cartridge).map((row) => ({ cartridge, row })))
  const without = (test) => pairs.filter((pair) => !test(pair)).map(({ cartridge, row }) => `${row.slug} (${cartridge.slug})`)
  const hasPicture = ({ cartridge: { spriteSet }, row: { slug } }) =>
    spriteSet === 'home' ? files.has(`home/${slug}.avif`) : sets.get(spriteSet)?.frames[slug]
  checks.none('no picture', without(hasPicture))
  checks.none('no cry', without(({ cartridge, row }) => files.has(`cries/${cartridge.cry}/${row.id}.mp3`)))
}

/** The atlases are those that sets/ names, they have the size that it tells, and every frame is inside its atlas. */
async function checkSheets(checks, files, sets) {
  const sheets = [...sets.values()].flatMap((set) => set.files)
  const onDisk = [...files].filter((file) => file.startsWith('atlas/'))
  checks.same('atlases and their names in sets/', onDisk, sheets.map(([name]) => name))

  const resized = []
  for (const [name, width, height] of sheets.filter(([name]) => files.has(name))) {
    const image = await sharp(path.join(OUT_MEDIA, name)).metadata()
    if (image.width !== width || image.height !== height) resized.push(`${name} is ${image.width}×${image.height}`)
  }
  checks.none('an atlas of another size than in sets/', resized)

  const outside = [...sets].flatMap(([name, set]) => {
    const isInside = ([sheet, x, y, w, h]) => {
      const [, width, height] = set.files[sheet] ?? []
      return x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= width && y + h <= height
    }
    const wrong = Object.entries(set.frames).filter(([, frame]) => !isInside(frame))
    return wrong.map(([slug]) => `${slug} (${name})`)
  })
  checks.none('a frame outside its atlas', outside)
}

/** A cover that is missing or left over: tools/covers.mjs was not run after a change in scripts/sources/covers. */
async function checkCovers(checks, { meta }) {
  const slugs = (await listFiles(COVER_SOURCES)).map(({ file }) => path.basename(file, '.webp'))
  const games = meta.cartridges.filter((cartridge) => cartridge.versions).map((cartridge) => cartridge.slug)
  checks.none('a box in scripts/sources/covers of no game', slugs.filter((slug) => !games.includes(slug)))
  const pictures = (await listFiles(OUT_COVERS)).map(({ file }) => file)
  checks.same('files in src/assets/covers', pictures, slugs.flatMap((slug) => [`${slug}.avif`, `${slug}-box.avif`]))
}

// --- budgets ---

/** Returns the size of index.json in bytes of gzip and all files of public/, v1 included. */
async function checkBudgets(checks) {
  const index = gzipSync(await fs.readFile(path.join(OUT_DATA, 'index.json'))).length
  checks.ok(`index.json: ${index} bytes gzip, the limit is ${MAX_INDEX_GZIP}`, index <= MAX_INDEX_GZIP)
  const files = await listFiles(path.join(ROOT, 'public'))
  const large = files.filter(({ size }) => size > MAX_FILE).map(({ file, size }) => `${file} (${size} bytes)`)
  checks.none(`files in public/ over ${MAX_FILE} bytes`, large)
  checks.ok(`${files.length} files in public/, the limit is ${MAX_PUBLIC_FILES}`, files.length <= MAX_PUBLIC_FILES)
  return { index, files }
}
