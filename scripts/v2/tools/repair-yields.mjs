// One-off network tool: base experience and EV yields by generation → scripts/sources/manual/yields/<list>.json.
// PokéAPI has one experience value per Pokémon, from mixed generations. Run it again only after changing a revision here
// and in SOURCES.md:
//
//   node scripts/v2/tools/repair-yields.mjs
//
// It writes nothing unless it understood every row, every form code and every tooltip.
import path from 'node:path'
import { loadCsv } from '../csv.mjs'
import { loadWikitext } from '../lib/bulbapedia.mjs'
import { writeFileAtomic } from '../lib/cache.mjs'
import { BuildError, log } from '../lib/log.mjs'
import { MANUAL_DIR } from '../lib/paths.mjs'

// `gen`: the last generation of the list; it has every species up to that generation.
const LISTS = [
  { name: 'III', gen: 3, title: 'List of Pokémon by effort value yield in Generation III', revid: 4081751 },
  { name: 'IV', gen: 4, title: 'List of Pokémon by effort value yield in Generation IV', revid: 4081750 },
  { name: 'V-VI', gen: 6, title: 'List of Pokémon by effort value yield in Generations V and VI', revid: 4320818 },
  { name: 'VII', gen: 7, title: 'List of Pokémon by effort value yield in Generation VII', revid: 4320879 },
  { name: 'VIII', gen: 8, title: 'List of Pokémon by effort value yield in Generation VIII', revid: 4324514 },
  { name: 'IX', gen: 9, title: 'List of Pokémon by effort value yield in Generation IX', revid: 4575864 },
]

// Form codes: lists III–VII use the short ones, VIII and IX the long ones. The same letter means different forms in
// different species, so only these are common: code → suffix of the species slug.
const COMMON_FORMS = {
  M: 'mega',
  MX: 'mega-x',
  MY: 'mega-y',
  T: 'therian',
  '-Mega': 'mega',
  '-Mega X': 'mega-x',
  '-Mega Y': 'mega-y',
  '-Primal': 'primal',
  '-Therian': 'therian',
  '-Alola': 'alola',
  '-Galar': 'galar',
  '-Hisui': 'hisui',
}

const MINIOR_CORES = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'].map((color) => `minior-${color}`)
const ZYGARDE_10 = ['zygarde-10', 'zygarde-10-power-construct']
const PALDEAN_TAUROS = ['combat', 'blaze', 'aqua'].map((breed) => `tauros-paldea-${breed}-breed`)

// Species slug → code → `pokemon.identifier`; checked before COMMON_FORMS. '' is a row without a code: the default Pokémon
// of the species, unless it is listed here. An empty array: PokéAPI has no such Pokémon, the row is left out.
const FORMS = {
  pikachu: { Pa: ['pikachu-starter'], '-Partner': ['pikachu-starter'] },
  eevee: { Pa: ['eevee-starter'], '-Partner': ['eevee-starter'] },
  ninetales: { A: ['ninetales-alola'] },
  dugtrio: { A: ['dugtrio-alola'] },
  tauros: { '-Paldea_Combat': PALDEAN_TAUROS },
  kyogre: { P: ['kyogre-primal'] },
  groudon: { P: ['groudon-primal'] },
  deoxys: {
    A: ['deoxys-attack'],
    D: ['deoxys-defense'],
    S: ['deoxys-speed'],
    '-Attack': ['deoxys-attack'],
    '-Defense': ['deoxys-defense'],
    '-Speed': ['deoxys-speed'],
  },
  wormadam: {
    G: ['wormadam-sandy'],
    S: ['wormadam-trash'],
    '-Plant': ['wormadam-plant'],
    '-Sandy': ['wormadam-sandy'],
    '-Trash': ['wormadam-trash'],
  },
  cherrim: { '-Sunshine': [] },
  rotom: {
    O: ['rotom-heat'],
    W: ['rotom-wash'],
    R: ['rotom-frost'],
    F: ['rotom-fan'],
    L: ['rotom-mow'],
    '-Heat': ['rotom-heat'],
    '-Wash': ['rotom-wash'],
    '-Frost': ['rotom-frost'],
    '-Fan': ['rotom-fan'],
    '-Mow': ['rotom-mow'],
  },
  shaymin: { S: ['shaymin-sky'], '-Sky': ['shaymin-sky'] },
  basculin: { '-White': ['basculin-white-striped'] },
  darmanitan: { Z: ['darmanitan-zen'], '-Zen': ['darmanitan-zen', 'darmanitan-galar-zen'] },
  kyurem: { W: ['kyurem-white'], B: ['kyurem-black'], '-White': ['kyurem-white'], '-Black': ['kyurem-black'] },
  meloetta: { P: ['meloetta-pirouette'], '-Pirouette': ['meloetta-pirouette'] },
  greninja: { A: ['greninja-ash'], '-Ash': ['greninja-ash'] },
  floette: { E: ['floette-eternal'], '-Eternal': ['floette-eternal'] },
  aegislash: { B: ['aegislash-blade'], '-Shield': ['aegislash-shield'], '-Blade': ['aegislash-blade'] },
  zygarde: {
    T: ZYGARDE_10,
    C: ['zygarde-complete'],
    '-10Percent': ZYGARDE_10,
    '-Complete': ['zygarde-complete'],
  },
  hoopa: { U: ['hoopa-unbound'], '-Unbound': ['hoopa-unbound'] },
  wishiwashi: { Sc: ['wishiwashi-school'], '-School': ['wishiwashi-school'] },
  minior: { R: MINIOR_CORES, '-Core': MINIOR_CORES },
  necrozma: {
    DM: ['necrozma-dusk'],
    DW: ['necrozma-dawn'],
    U: ['necrozma-ultra'],
    '-Dusk Mane': ['necrozma-dusk'],
    '-Dawn Wings': ['necrozma-dawn'],
    '-Ultra': ['necrozma-ultra'],
  },
  indeedee: { '-Male': ['indeedee-male'], '-Female': ['indeedee-female'] },
  zacian: { '': ['zacian-crowned'], '-Hero': ['zacian'] },
  zamazenta: { '': ['zamazenta-crowned'], '-Hero': ['zamazenta'] },
  eternatus: { '-Eternamax': ['eternatus-eternamax'] },
  calyrex: { '-Ice Rider': ['calyrex-ice'], '-Shadow Rider': ['calyrex-shadow'] },
  ursaluna: { '-Bloodmoon': ['ursaluna-bloodmoon'] },
  palafin: { '-Hero': ['palafin-hero'] },
  terapagos: { '-Terastal': ['terapagos-terastal'], '-Stellar': ['terapagos-stellar'] },
}

// A tooltip next to the experience is a value of some games: "<value> <scope>". Scope → version groups; an empty array: no
// game has the value (an update replaced it), so it is left out.
const TOOLTIP_SCOPES = {
  'in Generation V': ['black-white', 'black-2-white-2'],
  'in Black and White': ['black-white'],
  'in Omega Ruby and Alpha Sapphire': ['omega-ruby-alpha-sapphire'],
  'in Sun and Moon': ['sun-moon'],
  "in Let's Go, Pikachu! and Let's Go, Eevee!": ['lets-go-pikachu-lets-go-eevee'],
  'in Legends: Arceus': ['legends-arceus'],
  'in Scarlet and Violet version 1.0.0': [],
  'prior to Pokémon HOME version 1.2.0': [],
}

// Entries of the three tables above that some row needed: an unused one is a mistake or a leftover.
const used = new Set()

const EV_STATS = ['HP', 'Attack', 'Defense', 'Special Attack', 'Special Defense', 'Speed']
const ENGLISH = 9

async function main() {
  const dex = await loadDex()
  const files = []
  for (const list of LISTS) {
    const { entries, notes } = readList(list, await loadWikitext(list), dex)
    files.push([`${list.name}.json`, entries])
    const exceptions = Object.values(entries).filter((entry) => entry.except).length
    log(`  yields/${list.name}.json: ${Object.keys(entries).length} Pokémon, ${exceptions} with exceptions`)
    for (const note of notes) log(`    left out: ${note}`)
  }
  const unused = [
    ...Object.entries(FORMS).flatMap(([species, codes]) => Object.keys(codes).map((code) => `${species}|${code}`)),
    ...Object.keys(COMMON_FORMS),
    ...Object.keys(TOOLTIP_SCOPES),
  ].filter((key) => !used.has(key))
  if (unused.length) throw new BuildError(`Table entries that match no row: ${unused.join(', ')}`)

  for (const [name, entries] of files) {
    const lines = Object.entries(entries).map(([slug, entry]) => `  "${slug}": ${inlineJson(entry)}`)
    await writeFileAtomic(path.join(MANUAL_DIR, 'yields', name), `{\n${lines.join(',\n')}\n}\n`)
  }
}

/** Species by National number: slug, English name, generation, default Pokémon; and all `pokemon` slugs. */
async function loadDex() {
  const pokemon = (await loadCsv('pokemon')).rows
  const defaults = new Map(pokemon.filter((p) => p.is_default).map((p) => [p.species_id, p.identifier]))
  const names = new Map(
    (await loadCsv('pokemon_species_names')).rows
      .filter((n) => n.local_language_id === ENGLISH)
      .map((n) => [n.pokemon_species_id, n.name.replace('’', "'")]), // Farfetch’d: a straight apostrophe on Bulbapedia
  )
  const species = new Map(
    (await loadCsv('pokemon_species')).rows.map((s) => [
      s.id,
      { slug: s.identifier, gen: s.generation_id, name: names.get(s.id), defaultPokemon: defaults.get(s.id) },
    ]),
  )
  return { species, pokemon: new Set(pokemon.map((p) => p.identifier)) }
}

/** One page → `{ slug: { exp, ev, except? } }` in the order of the list. Fails with all problems of the page at once. */
function readList(list, wikitext, dex) {
  const entries = {}
  const notes = []
  const problems = []
  for (const line of tableRows(wikitext)) {
    try {
      const row = readRow(line)
      const species = dex.species.get(row.number)
      if (species?.name !== row.name) throw new Error(`#${row.number} is ${species?.name}`)
      const { entry, dropped } = readValues(row)
      const label = `${row.name}${row.code}`
      if (dropped) notes.push(`${label}, ${dropped}`)
      const slugs = findPokemon(species, row.code)
      if (!slugs.length) notes.push(`${label}, not a Pokémon in PokéAPI`)
      for (const slug of slugs) {
        if (!dex.pokemon.has(slug)) throw new Error(`no Pokémon "${slug}"`)
        if (entries[slug]) throw new Error(`second row for "${slug}"`)
        entries[slug] = entry
      }
    } catch (err) {
      problems.push(`${line}: ${err.message}`)
    }
  }
  for (const { gen, defaultPokemon } of dex.species.values()) {
    if (gen <= list.gen && !entries[defaultPokemon]) problems.push(`no row for ${defaultPokemon}`)
    if (gen > list.gen && entries[defaultPokemon]) problems.push(`${defaultPokemon} is from a later generation`)
  }
  if (problems.length) throw new BuildError(`${list.title}:\n  - ${problems.join('\n  - ')}`)
  return { entries, notes }
}

/** All lines of the only table with data, below its header. */
function tableRows(wikitext) {
  const lines = wikitext.split('\n')
  const start = lines.findIndex((line) => line.startsWith('!') && line.endsWith('| Total EVs')) + 1
  if (!start) throw new BuildError('No header of the yield table')
  return lines.slice(start, lines.indexOf('|}', start))
}

/** `{{lop/ev|game=6|003|form=M|Venusaur|281|0|0|0|2|1|0|Mega Venusaur}}`: `game` only picks the picture on the page. */
function readRow(line) {
  if (!/^\{\{lop\/ev\|.*\}\}$/.test(line)) throw new Error('not a yield row')
  const named = {}
  const cells = []
  for (const cell of splitCells(line.slice('{{lop/ev|'.length, -'}}'.length))) {
    const [, key, value] = cell.match(/^(\w+)=(.*)$/) ?? []
    if (!key) cells.push(cell.trim())
    else if (key === 'form' || key === 'game') named[key] = value.trim()
    else throw new Error(`parameter "${key}"`)
  }
  const [number, name, exp, ...rest] = cells
  if (rest.length !== EV_STATS.length && rest.length !== EV_STATS.length + 1) throw new Error(`${cells.length} cells`)
  return { number: Number(number), name, code: named.form ?? '', exp, ev: rest.slice(0, EV_STATS.length) }
}

/** Splits by `|`, except inside a nested `{{…}}`. */
function splitCells(text) {
  const cells = ['']
  let depth = 0
  for (const token of text.split(/(\{\{|\}\}|\|)/)) {
    if (token === '{{') depth++
    if (token === '}}') depth--
    if (token === '|' && depth === 0) cells.push('')
    else cells[cells.length - 1] += token
  }
  return cells
}

/** `entry` for the file; `dropped`: the tooltip, when no game has its value. */
function readValues(row) {
  const [, exp, tooltip] = row.exp.match(/^(\d+)(?:\{\{tt\|\*\|([^{|}]+)\}\})?$/) ?? []
  if (!(Number(exp) > 0)) throw new Error(`experience "${row.exp}"`)
  if (!row.ev.every((v) => /^[0-3]$/.test(v))) throw new Error(`EVs "${row.ev.join('|')}"`)
  const entry = { exp: Number(exp), ev: row.ev.map(Number) }
  if (!entry.ev.some(Boolean)) throw new Error('no EVs')
  if (!tooltip) return { entry }

  // "173 in Generation V" or "1 Attack EV in Black and White".
  const [, value, stat, scope] = tooltip.match(/^(\d+) (?:([A-Z][A-Za-z ]*) EV )?((?:in|prior to) .+)$/) ?? []
  const vgs = TOOLTIP_SCOPES[scope]
  if (!vgs || (stat && !EV_STATS.includes(stat))) throw new Error(`tooltip "${tooltip}"`)
  used.add(scope)
  if (!vgs.length) return { entry, dropped: tooltip }
  const old = stat ? { ev: entry.ev.map((v, i) => (EV_STATS[i] === stat ? Number(value) : v)) } : { exp: Number(value) }
  return { entry: { ...entry, except: [{ vgs, ...old }] } }
}

/** `pokemon.identifier` values of a row: several when PokéAPI splits the form further, none when it does not have it. */
function findPokemon(species, code) {
  const own = FORMS[species.slug]?.[code]
  if (own) {
    used.add(`${species.slug}|${code}`)
    return own
  }
  if (code === '') return [species.defaultPokemon]
  if (!COMMON_FORMS[code]) throw new Error(`form code "${code}"`)
  used.add(code)
  return [`${species.slug}-${COMMON_FORMS[code]}`]
}

const inlineJson = (value) => {
  if (Array.isArray(value)) return `[${value.map(inlineJson).join(', ')}]`
  if (typeof value !== 'object') return JSON.stringify(value)
  return `{ ${Object.entries(value).map(([key, v]) => `"${key}": ${inlineJson(v)}`).join(', ')} }`
}

main().catch((err) => {
  console.error(err instanceof BuildError ? `\n${err.message}` : err)
  process.exitCode = 1
})
