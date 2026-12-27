// meta.json (games, version groups, rulesets, type charts, shared indexes), the regional dexes, dex/<pokedex>.json, and the
// part of meta.json that the site has in its code, src/data/v2.
import { englishTexts, loadCsv } from './csv.mjs'
import { BuildError, log, warn } from './lib/log.mjs'
import { loadManual, loadRu } from './lib/manual.mjs'
import { PINS } from './sources.mjs'

// Names of the six values in every `stats` array, in its order (= stat ids 1–6 of PokéAPI).
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe']

// Version groups whose learnsets come from Showdown: PokéAPI has no rows for them.
const SHOWDOWN_VGS = ['legends-za', 'mega-dimension']

// PokéAPI links the dex of the Mega Dimension DLC to the base game too, but its species come only with the DLC.
const isWrongLink = (dex, vg) => dex === 'hyperspace' && vg === 'legends-za'

// Places with a map and a dex of their own that PokéAPI files under Paldea and Kalos.
const EXTRA_REGIONS = [
  { slug: 'kitakami', en: 'Kitakami' },
  { slug: 'blueberry', en: 'Blueberry Academy' },
  { slug: 'lumiose', en: 'Lumiose City' },
]

/**
 * `meta`: the content of meta.json. The other files refer to it by index: `types` (`stellar` is 18, `unknown` is 19),
 * `encounterMethods` and `encounterConditionValues`; `versionGroups[order - 1]` is the version group with that `order`.
 *
 * `dexFiles`: path in the data tree → `[[speciesId, number], …]` in dex order.
 */
export async function buildMeta({ built }) {
  const { dexes, dexFiles } = await buildDexes()
  const cartridges = await loadManual('cartridges')
  const rulesets = await loadManual('rulesets')
  const versionGroups = await buildVersionGroups({ cartridges, rulesets, dexes })
  const meta = {
    schema: 2,
    built,
    sources: PINS,
    types: await buildTypes(),
    typeCharts: await loadManual('type-charts'),
    stats: STATS,
    regions: await buildRegions(),
    dexes,
    natures: await buildNatures(),
    hatchSteps: await loadManual('hatch-steps'),
    rulesets: Object.fromEntries(Object.entries(rulesets).map(([key, { vg, ...fields }]) => [key, fields])),
    versionGroups,
    cartridges: [...cartridges, national(cartridges, versionGroups)],
    encounterMethods: await buildEncounterMethods(),
    encounterConditionValues: await buildEncounterConditionValues(),
  }
  report(meta)
  return { meta, dexFiles }
}

/**
 * Path in src/data/v2 → content: what the site needs before it loads any data. games.json is the part of `meta` that tells
 * the games apart, without the colours, plus the slugs of `encounterMethods`, which the rows of locations/ refer to by index,
 * and `defaultForms`: species → the form that the slug of its default Pokémon ends with, `deoxys` → `normal`.
 * type-charts.json is `meta.typeCharts`.
 */
export function buildAppData({ meta, pokemonBySlug }) {
  const { dexes, regions, types, stats, rulesets } = meta
  const withForm = [...pokemonBySlug.values()].filter((pokemon) => pokemon.isDefault && pokemon.form)
  const games = {
    cartridges: meta.cartridges.map(({ color, brand, ...cartridge }) => cartridge),
    versionGroups: meta.versionGroups.map(({ slug, order, gen, ruleset, dlcOf }) => ({ slug, order, gen, ruleset, dlcOf })),
    dexes,
    regions,
    types,
    stats,
    rulesets,
    encounterMethods: meta.encounterMethods.map(({ slug }) => slug),
    defaultForms: Object.fromEntries(withForm.map(({ slug, form }) => [slug.slice(0, -(form.length + 1)), form])),
  }
  return new Map([
    ['games.json', games],
    ['type-charts.json', meta.typeCharts],
  ])
}

/** The dexes of the main series, the National one first. */
async function buildDexes() {
  const names = await englishTexts('pokedex_prose')
  const numbers = Map.groupBy((await loadCsv('pokemon_dex_numbers')).rows, (row) => row.pokedex_id)
  const dexes = []
  const dexFiles = new Map()
  for (const { id, identifier: slug, is_main_series } of (await loadCsv('pokedexes')).rows) {
    if (!is_main_series) continue
    const entries = numbers.get(id).map((row) => [row.species_id, row.pokedex_number]).sort(([, a], [, b]) => a - b)
    // The dexes of Unova start with Victini, number 0.
    dexes.push({ slug, en: names.get(id), size: entries.length, ...(entries[0][1] === 0 && { zeroBased: true }) })
    dexFiles.set(`dex/${slug}.json`, entries)
  }
  return { dexes, dexFiles }
}

/** All 32 version groups by `order`, also the ones without a cartridge: DLC, Japanese Red/Green/Blue, spin-offs. */
async function buildVersionGroups({ cartridges, rulesets, dexes }) {
  const { rows, byId } = await loadCsv('version_groups')
  const rulesetOf = new Map(Object.entries(rulesets).flatMap(([key, { vg }]) => vg.map((slug) => [slug, key])))

  // The versions of a cartridge include those of its DLC, which have a version group of their own.
  const vgOfVersion = new Map(
    (await loadCsv('versions')).rows.map((row) => [row.identifier, byId.get(row.version_group_id).identifier]),
  )
  const baseOf = new Map()
  for (const { slug, vg, versions } of cartridges) {
    for (const version of versions) {
      const own = vgOfVersion.get(version)
      if (!own) throw new BuildError(`cartridges.json, ${slug}: PokéAPI has no version "${version}"`)
      if (own !== vg) baseOf.set(own, vg)
    }
  }

  const dexIds = new Map((await loadCsv('pokedexes')).rows.map((dex) => [dex.identifier, dex.id]))
  const links = new Set(
    (await loadCsv('pokedex_version_groups')).rows.map((link) => `${link.pokedex_id} ${link.version_group_id}`),
  )
  const dexesOf = (id, slug) =>
    dexes.map((dex) => dex.slug).filter((dex) => links.has(`${dexIds.get(dex)} ${id}`) && !isWrongLink(dex, slug))

  return rows
    .toSorted((a, b) => a.order - b.order)
    .map(({ id, identifier: slug, order, generation_id: gen }) => ({
      slug,
      order,
      gen,
      ruleset: rulesetOf.get(slug),
      learnset: SHOWDOWN_VGS.includes(slug) ? 'showdown' : (baseOf.get(slug) ?? slug),
      dexes: dexesOf(id, slug),
      dlcOf: baseOf.get(slug),
    }))
}

/**
 * The cartridge of all species and forms, by the rules of Scarlet/Violet; its texts go from the newest game down. It has no
 * `short`, `platform`, `color`, `brand`, `regions` and `versions`.
 */
function national(cartridges, versionGroups) {
  const orderOf = new Map(versionGroups.map((vg) => [vg.slug, vg.order]))
  const newestFirst = cartridges.toSorted((a, b) => orderOf.get(b.vg) - orderOf.get(a.vg))
  return {
    slug: 'national',
    name: 'National',
    vg: 'scarlet-violet',
    gen: 9,
    dexes: ['national'],
    defaultDex: 'national',
    spriteSet: 'home',
    cry: 'latest',
    flavorOrder: newestFirst.map((cartridge) => cartridge.slug),
  }
}

/** Index = id − 1 for the 18 types and Stellar, then `unknown` (id 10001): Curse before Generation V. */
async function buildTypes() {
  const { rows, byId } = await loadCsv('types')
  return [...rows.filter((type) => type.id < 10000), byId.get(10001)].map((type) => type.identifier)
}

/** The regions of the main series; Orre is only in Colosseum and XD. */
async function buildRegions() {
  const en = await englishTexts('region_names')
  const ru = await loadRu('regions')
  const regions = (await loadCsv('regions')).rows
    .filter((region) => region.identifier !== 'orre')
    .map(({ id, identifier: slug }) => ({ slug, en: en.get(id), ru: ru[slug] }))
  return [...regions, ...EXTRA_REGIONS]
}

/** The 25 natures; the five neutral ones raise and lower the same stat, so they have only a slug. */
async function buildNatures() {
  // A flavour is an attribute of a contest type in PokéAPI: Cool is Spicy, Beauty is Dry…
  const flavors = await englishTexts('contest_type_names', 'flavor')
  const flavor = (id) => flavors.get(id).toLowerCase()
  return (await loadCsv('natures')).rows.map((nature) => {
    const slug = nature.identifier
    if (nature.increased_stat_id === nature.decreased_stat_id) return { slug }
    return {
      slug,
      up: STATS[nature.increased_stat_id - 1],
      down: STATS[nature.decreased_stat_id - 1],
      likes: flavor(nature.likes_flavor_id),
      hates: flavor(nature.hates_flavor_id),
    }
  })
}

async function buildEncounterMethods() {
  const names = await englishTexts('encounter_method_prose')
  return (await loadCsv('encounter_methods')).rows.map(({ id, identifier: slug }) => ({ slug, en: names.get(id) }))
}

async function buildEncounterConditionValues() {
  const names = await englishTexts('encounter_condition_value_prose')
  const conditions = (await loadCsv('encounter_conditions')).byId
  const values = (await loadCsv('encounter_condition_values')).rows.map((value) => ({
    slug: value.identifier,
    condition: conditions.get(value.encounter_condition_id).identifier,
    en: names.get(value.id),
  }))
  const unnamed = values.filter((value) => !value.en).map((value) => value.slug)
  if (unnamed.length) warn(`encounter conditions without an English name in PokéAPI: ${unnamed.join(', ')}`)
  return values
}

function report({ cartridges, versionGroups, typeCharts, dexes }) {
  log(`  meta: ${cartridges.length - 1} cartridges + National, ${versionGroups.length} version groups`)
  const charts = Object.entries(typeCharts).map(([era, { types, chart }]) => {
    const cells = Object.values(chart).reduce((sum, row) => sum + Object.keys(row).length, 0)
    return `${era} ${types.length} types, ${cells} cells`
  })
  log(`  type charts: ${charts.join('; ')}`)
  log(`  dexes: ${dexes.map((dex) => `${dex.slug} ${dex.size}`).join(', ')}`)
}
