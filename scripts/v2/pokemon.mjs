// pokemon/<slug>.json: everything about one Pokémon or one of its forms, with the values of every generation and game.
import { isDeepStrictEqual } from 'node:util'
import { ENGLISH, englishTexts, loadCsv } from './csv.mjs'
import { loadEvolutions } from './evolution.mjs'
import { BuildError, log, warn } from './lib/log.mjs'
import { loadManual, loadRu } from './lib/manual.mjs'

// Stat ids of PokéAPI in the order of meta.stats, and in Generation I, which had one Special instead of two.
const STATS = [1, 2, 3, 4, 5, 6]
const SPECIAL = 9
const STATS_GEN1 = [1, 2, 3, SPECIAL, 6]

// List of yields for each generation, from the first one on.
const YIELD_LISTS = ['III', 'III', 'III', 'IV', 'V-VI', 'V-VI', 'VII', 'VIII', 'IX']
// In Generations I and II a defeated Pokémon gives its base stats instead of an EV yield.
const FIRST_EV_GEN = 3

const PAL_PARK_GEN = 4

// Hidden abilities came with Generation V. In PokéAPI all of them are in this slot.
const FIRST_HIDDEN_GEN = 5
const HIDDEN_SLOT = 3

/**
 * `pokemonBySlug`: slug → content of pokemon/<slug>.json, for all Pokémon of PokéAPI, forms included.
 *
 * `types` are indexes of meta.types. A form has the values of its species where PokéAPI and Bulbapedia keep them only
 * for the species: catch rate, breeding, growth, friendship. `learn` and `encounters` have only its own rows, so they are
 * empty for a form that never had any (Gigantamax forms, most Megas).
 */
export async function buildPokemon({ meta, learnersByVg, encountersByPokemon }) {
  const { rows: allPokemon } = await loadCsv('pokemon')
  const defaultOf = new Map(allPokemon.filter((row) => row.is_default).map((row) => [row.species_id, row]))

  const { ownFormOf, formsOf, formSlugs } = await loadForms(allPokemon)
  const typesOf = await loadTypes(meta)
  const statsOf = await loadStats(meta)
  const { abilitiesOf, inherited } = await loadAbilities()
  const speciesValuesOf = await loadSpeciesValues()
  const { yieldsOf, unknown } = await loadYields(meta)
  const textsOf = await loadTexts()
  const evolutionOf = await loadEvolutions({ meta, formSlugs })
  const learnsets = learnsetsByPokemon(learnersByVg)

  const pokemonBySlug = new Map()
  for (const row of allPokemon) {
    const { id, identifier: slug, species_id: species, height, weight } = row
    const ownForm = ownFormOf.get(id)
    const pokemon = { id, slug, species, gen: ownForm.gen, ownFormId: ownForm.id, base: defaultOf.get(species) }
    pokemonBySlug.set(slug, {
      id,
      slug,
      species,
      form: ownForm.name,
      isDefault: Boolean(row.is_default),
      gen: ownForm.gen,
      height,
      weight,
      ...typesOf(pokemon),
      ...statsOf(pokemon),
      ...abilitiesOf(pokemon),
      ...speciesValuesOf(pokemon),
      ...yieldsOf(pokemon),
      ...textsOf(pokemon),
      evolution: evolutionOf.get(species),
      forms: formsOf.get(species),
      learn: learnsets.get(id) ?? {},
      encounters: encountersByPokemon.get(id) ?? {},
    })
  }

  report({ pokemonBySlug, formsOf, inherited, unknown })
  return { pokemonBySlug }
}

// --- forms ---

/**
 * `ownFormOf`: Pokémon id → `{ id, name, gen }` of the form that is this Pokémon. `name` is the end of its slug after the
 * slug of the species, `gen` the generation where the form appeared.
 *
 * `formsOf`: species id → `forms` of the file, the default form first. `cosmetic` forms are not Pokémon of their own.
 *
 * `formSlugs`: form id → slug in `forms`.
 */
async function loadForms(allPokemon) {
  const species = (await loadCsv('pokemon_species')).byId
  const vgs = (await loadCsv('version_groups')).byId
  const formsByPokemon = Map.groupBy((await loadCsv('pokemon_forms')).rows, (form) => form.pokemon_id)
  const labelsOf = await loadLabels()

  const ownFormOf = new Map()
  const allForms = []
  for (const { id, identifier: slug, species_id, is_default } of allPokemon) {
    const forms = formsByPokemon.get(id)
    // The builds and modes of Koraidon and Miraidon have no form marked as the default one.
    const own = forms.find((form) => form.is_default) ?? forms.toSorted((a, b) => a.form_order - b.form_order)[0]
    ownFormOf.set(id, {
      id: own.id,
      name: slug.slice(species.get(species_id).identifier.length + 1) || undefined,
      gen: vgs.get(own.introduced_in_version_group_id).generation_id,
    })
    for (const form of forms) {
      const cosmetic = form !== own
      // As in the media files, a Pokémon and its own form have one slug, that of the Pokémon: `unown`, not `unown-a`.
      const isDefault = Boolean(is_default) && !cosmetic
      allForms.push({ form, speciesId: species_id, slug: cosmetic ? form.identifier : slug, cosmetic, isDefault })
    }
  }

  const formsOf = new Map()
  for (const [speciesId, forms] of Map.groupBy(allForms, (entry) => entry.speciesId)) {
    const labels = labelsOf(forms.map(({ form }) => form.id))
    forms.sort((a, b) => b.isDefault - a.isDefault || a.form.order - b.form.order || a.form.form_order - b.form.form_order)
    formsOf.set(
      speciesId,
      forms.map(({ form, slug, cosmetic, isDefault }) => ({
        slug,
        // The default form goes by the name of its species: "Deoxys", not "Deoxys Normal".
        label: isDefault ? undefined : labels.get(form.id),
        cosmetic: cosmetic || undefined,
        battleOnly: Boolean(form.is_battle_only) || undefined,
      })),
    )
  }
  const formSlugs = new Map(allForms.map(({ form, slug }) => [form.id, slug]))
  return { ownFormOf, formsOf, formSlugs }
}

/**
 * `(ids of the forms of one species) → Map id → English label`. That is the name of the form, "Alolan Form". Where it is
 * missing or the same for several forms ("Zen Mode", "Gigantamax Form"), the full name helps: "Partner Pikachu".
 */
async function loadLabels() {
  const formNames = await englishTexts('pokemon_form_names', 'form_name')
  const fullNames = await englishTexts('pokemon_form_names', 'pokemon_name')
  return (ids) => {
    const isClear = (names, id) => names.get(id) && ids.every((other) => other === id || names.get(other) !== names.get(id))
    return new Map(
      ids.map((id) => {
        const clear = [formNames, fullNames].find((names) => isClear(names, id)) ?? formNames
        return [id, clear.get(id) ?? fullNames.get(id)]
      }),
    )
  }
}

// --- values with a history ---

/**
 * The older values of something that changed between generations: `[{ until, value }]`, from the oldest one; `until` is
 * the last generation where `value` was in effect.
 *
 * `rows` are those of a `*_past` table for one Pokémon, `generation_id` being that `until`. A row is written only for what
 * changed after it, so every step starts from the newer value: `merge(newer value, rows of one generation)`.
 */
function olderValues(current, rows, merge) {
  const older = []
  let newer = current
  const byGen = Map.groupBy(rows ?? [], (row) => row.generation_id)
  for (const until of [...byGen.keys()].sort((a, b) => b - a)) {
    const value = merge(newer, byGen.get(until))
    // Equal ones: rows of `pokemon_stats_past` that differ only in the EV yield.
    if (!isDeepStrictEqual(value, newer)) older.unshift({ until, value })
    newer = value
  }
  return older
}

/** For the optional keys: an empty list is left out of the file. */
const orNone = (list) => (list.length ? list : undefined)

const byPokemonId = async (table) => Map.groupBy((await loadCsv(table)).rows, (row) => row.pokemon_id)

/** `types`, `typesPast` */
async function loadTypes(meta) {
  const indexOf = new Map((await loadCsv('types')).rows.map((type) => [type.id, meta.types.indexOf(type.identifier)]))
  const now = await byPokemonId('pokemon_types')
  const past = await byPokemonId('pokemon_types_past')
  const listOf = (rows) => rows.toSorted((a, b) => a.slot - b.slot).map((row) => indexOf.get(row.type_id))
  return ({ id }) => {
    const types = listOf(now.get(id))
    // Unlike the other tables this one has all types of the generation: Jigglypuff has a row for Normal and none that
    // says that the second type was missing.
    const older = olderValues(types, past.get(id), (_, rows) => listOf(rows))
    return { types, typesPast: orNone(older.map(({ until, value }) => ({ until, types: value }))) }
  }
}

/** `stats`, `statsPast`, `statsBy` */
async function loadStats(meta) {
  const now = await byPokemonId('pokemon_stats')
  const past = await byPokemonId('pokemon_stats_past')
  const fixes = new Map((await loadManual('stat-fixes')).map((fix) => [fix.pokemon, fix]))
  await checkSlugs('stat-fixes.json', fixes.keys(), 'pokemon')

  const merge = (stats, rows) => ({ ...stats, ...Object.fromEntries(rows.map((row) => [row.stat_id, row.base_stat])) })
  const listOf = (stats) => (SPECIAL in stats ? STATS_GEN1 : STATS).map((id) => stats[id])
  // Stats of a manual row, `{ hp: 70, … }`, as rows of PokéAPI.
  const rowsOf = ({ until, stats }) =>
    Object.entries(stats).map(([name, value]) => ({
      generation_id: until,
      stat_id: STATS[meta.stats.indexOf(name)],
      base_stat: value,
    }))

  return ({ id, slug }) => {
    const { replacePast, statsBy } = fixes.get(slug) ?? {}
    const stats = merge({}, now.get(id))
    const older = olderValues(stats, replacePast ? rowsOf(replacePast) : past.get(id), merge)
    return {
      stats: listOf(stats),
      statsPast: orNone(older.map(({ until, value }) => ({ until, stats: listOf(value) }))),
      statsBy: statsBy && [{ vgs: statsBy.vgs, stats: listOf(merge(stats, rowsOf(statsBy))) }],
    }
  }
}

/**
 * `abilities`, `abilitiesPast`. That a whole game has no abilities is a matter of its ruleset, not of these lists.
 *
 * `inherited`: the Pokémon without abilities in PokéAPI, new Megas of Legends: Z-A. They have those of the default form.
 */
async function loadAbilities() {
  const names = (await loadCsv('abilities')).byId
  const now = await byPokemonId('pokemon_abilities')
  const past = await byPokemonId('pokemon_abilities_past')
  // Slot → ability. A past row without an ability says that the slot was empty.
  const merge = (abilities, rows) => {
    const slots = { ...abilities }
    for (const { slot, ability_id, is_hidden } of rows) {
      if (ability_id === null) delete slots[slot]
      else slots[slot] = { slug: names.get(ability_id).identifier, slot, hidden: Boolean(is_hidden) }
    }
    return slots
  }
  // "This slot was empty until Generation IV." PokéAPI says so for most of the older Pokémon that have a hidden ability now,
  // but not for 21 of them: Koffing, Articuno, Totodile and others.
  const notHiddenYet = { generation_id: FIRST_HIDDEN_GEN - 1, slot: HIDDEN_SLOT, ability_id: null }
  const inherited = []
  const abilitiesOf = ({ id, slug, gen, base }) => {
    if (!now.has(id)) inherited.push(slug)
    const abilities = merge({}, now.get(id) ?? now.get(base.id))
    const pastRows = past.get(id) ?? []
    const older = olderValues(abilities, gen < FIRST_HIDDEN_GEN ? [...pastRows, notHiddenYet] : pastRows, merge)
    return {
      abilities: Object.values(abilities),
      abilitiesPast: orNone(older.map(({ until, value }) => ({ until, abilities: Object.values(value) }))),
    }
  }
  return { abilitiesOf, inherited }
}

// --- values of the species ---

/** Catch rate, breeding, growth, friendship, Pal Park. */
async function loadSpeciesValues() {
  const species = (await loadCsv('pokemon_species')).byId
  const catchRates = await loadManual('catch-rates')
  await checkSlugs('catch-rates.json', catchRates.map((rate) => rate.species), 'pokemon_species')
  const catchRatesOf = Map.groupBy(catchRates, (rate) => rate.species)

  const groupNames = (await loadCsv('egg_groups')).byId
  const eggGroupsOf = Map.groupBy((await loadCsv('pokemon_egg_groups')).rows, (row) => row.species_id)
  const growthRates = (await loadCsv('growth_rates')).byId
  const chains = (await loadCsv('evolution_chains')).byId
  const items = (await loadCsv('items')).byId
  const areas = (await loadCsv('pal_park_areas')).byId
  const palParkOf = new Map((await loadCsv('pal_park')).rows.map((row) => [row.species_id, row]))

  return ({ species: id, gen }) => {
    const row = species.get(id)
    const palPark = gen <= PAL_PARK_GEN ? palParkOf.get(id) : undefined
    return {
      capture: row.capture_rate,
      captureBy: catchRatesOf.get(row.identifier)?.map(({ vgs, value }) => ({ vgs, value })),
      hatchCycles: row.hatch_counter,
      genderRate: row.gender_rate,
      eggGroups: eggGroupsOf.get(id).map((link) => groupNames.get(link.egg_group_id).identifier),
      growth: growthRates.get(row.growth_rate_id).identifier,
      happiness: row.base_happiness,
      legendary: Boolean(row.is_legendary) || undefined,
      mythical: Boolean(row.is_mythical) || undefined,
      baby: Boolean(row.is_baby) || undefined,
      // The incense a parent holds to get the baby of the family; the whole family has it.
      babyTrigger: items.get(chains.get(row.evolution_chain_id).baby_trigger_item_id)?.identifier,
      palPark: palPark && { area: areas.get(palPark.area_id).identifier, score: palPark.base_score, rate: palPark.rate },
    }
  }
}

/**
 * `baseExp`, `evYield` and their `*By`, from the generation where the Pokémon appeared. The lists have a form only when
 * it differs from the default one.
 *
 * `unknown`: the Pokémon that no list has, the new Megas of Legends: Z-A. Their yields are empty.
 */
async function loadYields(meta) {
  const newMegas = await loadManual('megas-za')
  await checkSlugs('megas-za.json', Object.keys(newMegas), 'pokemon')
  const files = new Map()
  for (const name of new Set(YIELD_LISTS)) {
    files.set(name, await loadManual(`yields/${name}`))
    await checkSlugs(`yields/${name}.json`, Object.keys(files.get(name)), 'pokemon')
  }
  const genOfVg = new Map(meta.versionGroups.map((vg) => [vg.slug, vg.gen]))

  const unknown = []
  const yieldsOf = ({ slug, gen: firstGen, base }) => {
    if (newMegas[slug]) {
      unknown.push(slug)
      return { baseExp: [], evYield: [] }
    }
    const baseExp = []
    const baseExpBy = []
    const evYield = []
    const evYieldBy = []
    for (const [i, name] of YIELD_LISTS.entries()) {
      const gen = i + 1
      if (gen < firstGen) continue
      const list = files.get(name)
      const entry = list[slug] ?? list[base.identifier]
      if (!entry) throw new BuildError(`yields/${name}.json has no entry for ${slug}`)
      addChange(baseExp, gen, entry.exp)
      if (gen >= FIRST_EV_GEN) addChange(evYield, gen, entry.ev)
      for (const { vgs, exp, ev } of entry.except ?? []) {
        // A list can cover two generations.
        const here = vgs.filter((vg) => genOfVg.get(vg) === gen)
        if (!here.length) continue
        if (exp !== undefined) baseExpBy.push({ vgs: here, n: exp })
        if (ev !== undefined) evYieldBy.push({ vgs: here, ev })
      }
    }
    return { baseExp, baseExpBy: orNone(baseExpBy), evYield, evYieldBy: orNone(evYieldBy) }
  }
  return { yieldsOf, unknown }
}

/** Adds `[gen, value]` to a list of changes if the value is not the one of the generation before. */
function addChange(changes, gen, value) {
  if (!isDeepStrictEqual(changes.at(-1)?.[1], value)) changes.push([gen, value])
}

// --- texts ---

/** `genus`, `flavor`. PokéAPI has the categories of species only; those of some forms come from Pokémon GO. */
async function loadTexts() {
  const genera = await englishTexts('pokemon_species_names', 'genus')
  const formGenera = await loadRu('genus-en-forms')
  await checkSlugs('genus-en-forms.json', Object.keys(formGenera), 'pokemon')
  const speciesFlavor = await loadFlavor('pokemon_species_flavor_text')
  const formFlavor = await loadFlavor('pokemon_form_flavor_text')
  return ({ slug, species, ownFormId }) => ({
    genus: { en: formGenera[slug] ?? genera.get(species) },
    flavor: { ...speciesFlavor.get(species), ...formFlavor.get(ownFormId) },
  })
}

/** Id in the first column of the table → `{ version: text }`, the English Pokédex texts. */
async function loadFlavor(table) {
  const versions = (await loadCsv('versions')).byId
  const { rows } = await loadCsv(table)
  const [idColumn] = Object.keys(rows[0])
  const texts = new Map()
  for (const row of rows) {
    if (row.language_id !== ENGLISH) continue
    const id = row[idColumn]
    if (!texts.has(id)) texts.set(id, {})
    texts.get(id)[versions.get(row.version_id).identifier] = joinLines(row.flavor_text)
  }
  return texts
}

/** PokéAPI keeps the line breaks of the game's text box (`\n`), its pages (`\f`) and the hyphens of broken words. */
const joinLines = (text) =>
  text
    .replace(/\u00AD\s*/g, '') // "sun\u00AD\nlight": a soft hyphen, the word has none
    .replace(/(?<=\S[-—])[\n\f]/g, '') // "bluish-\nwhite": the hyphen is a part of the word
    .replace(/\s+/g, ' ')
    .trim()

// --- learnsets ---

/** Pokémon id → `{ vg: [[moveId, method, level?], …] }`, by method, level and move id. */
function learnsetsByPokemon(learnersByVg) {
  const learnsets = new Map()
  for (const [vg, learners] of learnersByVg) {
    for (const [moveId, rows] of Object.entries(learners)) {
      for (const [pokemonId, method, level] of rows) {
        if (!learnsets.has(pokemonId)) learnsets.set(pokemonId, {})
        const own = learnsets.get(pokemonId)
        own[vg] ??= []
        own[vg].push([Number(moveId), method, level])
      }
    }
  }
  for (const own of learnsets.values()) {
    for (const rows of Object.values(own)) rows.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0])
  }
  return learnsets
}

// --- checks and report ---

/** A misspelt slug in a manual table would change nothing and say nothing. */
async function checkSlugs(file, slugs, table) {
  const known = new Set((await loadCsv(table)).rows.map((row) => row.identifier))
  const unknown = [...slugs].filter((slug) => !known.has(slug))
  if (unknown.length) throw new BuildError(`${file}: not in ${table} of PokéAPI: ${unknown.join(', ')}`)
}

function report({ pokemonBySlug, formsOf, inherited, unknown }) {
  const all = [...pokemonBySlug.values()]
  const count = (key) => all.filter((pokemon) => pokemon[key]).length
  const forms = [...formsOf.values()].flat()
  log(`  pokemon: ${all.length}, forms: ${forms.length}, ${forms.filter((form) => form.cosmetic).length} of them cosmetic`)
  log(`  with older values: types ${count('typesPast')}, stats ${count('statsPast')}, abilities ${count('abilitiesPast')}`)
  const by = ['statsBy', 'captureBy', 'baseExpBy', 'evYieldBy'].map((key) => `${key} ${count(key)}`)
  log(`  with values of single games: ${by.join(', ')}`)
  log(`  abilities of the default form: ${inherited.join(', ')}`)
  log(`  no base experience and EV yield in the sources: ${unknown.length} new Megas of Legends: Z-A`)

  const textless = all.filter((pokemon) => !Object.keys(pokemon.flavor).length).map((pokemon) => pokemon.slug)
  if (textless.length) warn(`no English Pokédex text: ${textless.join(', ')}`)
  const unnamed = [...formsOf.values()].flatMap(([, ...others]) => others.filter((form) => !form.label))
  if (unnamed.length) warn(`forms without an English name in PokéAPI: ${unnamed.map((form) => form.slug).join(', ')}`)
  const shared = [...formsOf.values()].flatMap((list) =>
    list.filter((form) => form.label && list.some((other) => other !== form && other.label === form.label)),
  )
  if (shared.length) warn(`forms with the same name in PokéAPI: ${shared.map((form) => form.slug).join(', ')}`)
}
