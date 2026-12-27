// index.json (all Pokémon in short, for the grid and the search), the English texts except those of the moves
// (moves.mjs), and the Russian ones, i18n/ru.
import { gzipSync } from 'node:zlib'
import { englishTexts, loadCsv } from './csv.mjs'
import { locationNames } from './encounters.mjs'
import { log, warn } from './lib/log.mjs'
import { loadManual, loadRu } from './lib/manual.mjs'
import { canonicalJson } from './lib/write.mjs'

const COLS = ['id', 'slug', 'species', 'form', 'types', 'stats', 'gen', 'avail', 'past']

// Battle forms that only some games have, by slug. Any other one is in every game that has its Pokémon, from the game that
// introduced it on. For Megas in Legends: Z-A see loadAvailability.
const MEGA_GAMES = ['x-y', 'omega-ruby-alpha-sapphire', 'sun-moon', 'ultra-sun-ultra-moon', 'lets-go-pikachu-lets-go-eevee']
const GAMES_OF_BATTLE_FORMS = [
  [/-mega(-|$)|-primal$/, MEGA_GAMES],
  [/-gmax$/, ['sword-shield']],
  [/-totem(-|$)/, ['sun-moon', 'ultra-sun-ultra-moon']],
  [/^necrozma-ultra$/, ['ultra-sun-ultra-moon']],
]

// Values of megas-za.json → the version group that brought the Mega.
const VG_OF_NEW_MEGA = { za: 'legends-za', md: 'mega-dimension' }

// `short` of this ability in PokéAPI is a broken piece of another one, "When Ignores moves and abilities that draw in
// moves."; `full` is one plain sentence and serves as both.
const BROKEN_SHORT_TEXT = 'cotton-down'

// File in i18n/ru → source in scripts/sources/ru.
const RU_FILES = {
  names: 'species',
  genus: 'genus',
  types: 'types',
  regions: 'regions',
  'moves-hint': 'moves-hint',
  'items-hint': 'items-hint',
  'move-effects': 'effects/moves',
  'ability-effects': 'effects/abilities',
}

// --- index.json ---

/**
 * The content of index.json: one row for each file in pokemon/, by id. `types`, `stats` and `gen` are those of the file,
 * `past` its other types and stats: `{ t: [[until, type1, type2?]], s: [[until, …stats]], v: [[order, …stats]] }`. `t` and
 * `s` are the older ones, `v` those of single version groups, `statsBy` of the file; `v` goes before `s`. A cosmetic form
 * has no row, it goes with its Pokémon.
 *
 * `avail` tells the games that have the Pokémon: the sum of 2 ** (order − 1) of their version groups. Read a bit by
 * division, `Math.floor(avail / 2 ** (order - 1)) % 2`. The bits of version groups without learnsets are 0: a DLC counts as
 * its base game. Only Mega Dimension has a bit of its own; the cartridge Legends: Z-A is the two bits together.
 */
export async function buildIndex({ meta, dexFiles, learnersByVg, pokemonBySlug }) {
  const vgs = meta.versionGroups.filter((vg) => learnersByVg.has(vg.slug))
  const orderOf = new Map(meta.versionGroups.map((vg) => [vg.slug, vg.order]))
  const otherForms = await loadOtherForms(pokemonBySlug)
  const pokemonIn = await loadAvailability({ vgs, dexFiles, learnersByVg, pokemonBySlug, otherForms })

  const rows = [...pokemonBySlug.values()].map((pokemon) => {
    const { id, slug, species, form, types, typesPast, stats, statsPast, statsBy, gen } = pokemon
    const avail = vgs.filter((vg) => pokemonIn.get(vg.slug).has(id)).reduce((sum, vg) => sum + 2 ** (vg.order - 1), 0)
    const past = (typesPast || statsPast || statsBy) && {
      t: typesPast?.map((era) => [era.until, ...era.types]),
      s: statsPast?.map((era) => [era.until, ...era.stats]),
      v: statsBy?.flatMap((own) => own.vgs.map((vg) => [orderOf.get(vg), ...own.stats])),
    }
    return [id, slug, species, form, types, stats, gen, avail, past]
  })
  const index = { cols: COLS, rows }
  report({ index, pokemonIn, otherForms })
  return index
}

/**
 * Version group → Set of the ids of its Pokémon: those that learn moves there, the species of its dexes, the battle forms
 * of both and the forms that the game introduced.
 */
async function loadAvailability({ vgs, dexFiles, learnersByVg, pokemonBySlug, otherForms }) {
  const newMegas = await loadManual('megas-za')
  const defaults = [...pokemonBySlug.values()].filter((pokemon) => pokemon.isDefault)
  const defaultOf = new Map(defaults.map((pokemon) => [pokemon.species, pokemon]))

  const pokemonIn = new Map()
  const added = { byDex: [], replaced: [], battle: [], debut: [] } // for the report
  for (const vg of vgs) {
    const learners = new Set(Object.values(learnersByVg.get(vg.slug)).flatMap((rows) => rows.map(([id]) => id)))
    const here = new Set(learners)

    // A dex names only the species. Where the default Pokémon learns nothing, but a form that is new in this very game
    // does, the form stands for the species: Hisuian Growlithe in Legends: Arceus, Speed Deoxys in Emerald. An older form
    // does not: that PokéAPI has only the Origin Forme of Giratina in Legends: Arceus is a gap.
    const replaced = new Set(
      otherForms.filter(({ id, debut }) => learners.has(id) && debut.identifier === vg.slug).map((form) => form.species),
    )
    for (const [species] of vg.dexes.flatMap((dex) => dexFiles.get(`dex/${dex}.json`))) {
      const { id, slug } = defaultOf.get(species)
      if (here.has(id)) continue
      if (!replaced.has(species)) here.add(id)
      added[replaced.has(species) ? 'replaced' : 'byDex'].push(`${slug} (${vg.slug})`)
    }

    // PokéAPI has no learnsets for Gigantamax forms and lacks those of some others. In Legends: Z-A every form of the game
    // has a learnset, because moves.mjs takes the forms from Showdown.
    const maybeWithoutLearnset = vg.learnset === 'showdown' ? [] : otherForms
    for (const { id, slug, species, battleOnly, debut } of maybeWithoutLearnset) {
      if (!battleOnly || here.has(id) || !here.has(defaultOf.get(species).id) || debut.order > vg.order) continue
      const [, games] = GAMES_OF_BATTLE_FORMS.find(([pattern]) => pattern.test(slug)) ?? []
      if (games && !games.includes(vg.slug)) continue
      here.add(id)
      added.battle.push(`${slug} (${vg.slug})`)
    }

    // A form is in the game that introduced it, even if PokéAPI has no learnset for it there: Origin Forme Dialga and Palkia
    // in Legends: Arceus.
    const speciesHere = new Set([...pokemonBySlug.values()].filter(({ id }) => here.has(id)).map(({ species }) => species))
    for (const { id, slug, species, debut } of maybeWithoutLearnset) {
      if (debut.identifier !== vg.slug || here.has(id) || !speciesHere.has(species)) continue
      here.add(id)
      added.debut.push(`${slug} (${vg.slug})`)
    }

    // PokéAPI has all new Megas in Mega Dimension, and their learnsets go by the dex of the species: Raichu is in the base
    // game, its Megas are not.
    for (const [slug, source] of Object.entries(newMegas)) {
      const { id } = pokemonBySlug.get(slug)
      if (VG_OF_NEW_MEGA[source] === vg.slug) here.add(id)
      else here.delete(id)
    }
    pokemonIn.set(vg.slug, here)
  }

  log(`  in a game by its dex, without a learnset: ${added.byDex.join(', ')}`)
  log(`  in a dex, but the game has only another form: ${added.replaced.join(', ')}`)
  const others = added.battle.filter((name) => !name.includes('-gmax '))
  log(`  battle forms without a learnset: ${added.battle.length - others.length} Gigantamax, ${others.join(', ')}`)
  log(`  other forms without a learnset in the game that introduced them: ${added.debut.join(', ')}`)
  return pokemonIn
}

/** The Pokémon that are not the default one of their species; `debut` is the version group that introduced the form. */
async function loadOtherForms(pokemonBySlug) {
  const vgs = (await loadCsv('version_groups')).byId
  // Each of them has exactly one form.
  const forms = new Map((await loadCsv('pokemon_forms')).rows.map((form) => [form.pokemon_id, form]))
  return [...pokemonBySlug.values()]
    .filter((pokemon) => !pokemon.isDefault)
    .map(({ id, slug, species }) => {
      const { is_battle_only, introduced_in_version_group_id: debut } = forms.get(id)
      return { id, slug, species, battleOnly: Boolean(is_battle_only), debut: vgs.get(debut) }
    })
}

function report({ index, pokemonIn, otherForms }) {
  const { rows } = index
  log(`  index: ${rows.length} Pokémon, ${(gzipSync(canonicalJson(index)).length / 1024).toFixed(1)} KB gzip`)

  // Without battle forms: the Mega of Garchomp that came with Mega Dimension does not put Garchomp itself there.
  const battleForms = new Set(otherForms.filter((form) => form.battleOnly).map((form) => form.id))
  const speciesIn = (...vgs) => {
    const here = rows.filter(([id]) => !battleForms.has(id) && vgs.some((vg) => pokemonIn.get(vg).has(id)))
    return new Set(here.map(([, , species]) => species)).size
  }
  log(`  species in the games: ${[...pokemonIn.keys()].map((vg) => `${vg} ${speciesIn(vg)}`).join(', ')}`)
  log(`  species in Legends: Z-A with its DLC: ${speciesIn('legends-za', 'mega-dimension')}`)

  const nowhere = rows.filter(([id]) => ![...pokemonIn.values()].some((ids) => ids.has(id))).map(([, slug]) => slug)
  if (nowhere.length) warn(`Pokémon that no game has: ${nowhere.join(', ')}`)
}

// --- texts ---

/** Path in the data tree → content, for text/en except `moves` and `move-effects`. */
export async function buildTexts({ pokemonBySlug }) {
  const genera = await englishTexts('pokemon_species_names', 'genus')
  return new Map(
    Object.entries({
      names: Object.fromEntries(await englishTexts('pokemon_species_names')),
      forms: formLabels(pokemonBySlug),
      genus: { ...Object.fromEntries(genera), ...(await loadRu('genus-en-forms')) },
      abilities: await namesBySlug('abilities', await englishTexts('ability_names'), isMainSeries),
      items: await namesBySlug('items', await englishTexts('item_names')),
      locations: await namesBySlug('locations', await locationNames()),
      'egg-groups': await namesBySlug('egg_groups', await englishTexts('egg_group_prose')),
      'ability-effects': await buildAbilityEffects(),
    }).map(([name, content]) => [`text/en/${name}.json`, content]),
  )
}

/** The labels of `forms` in the Pokémon files. A default form has none: it goes by the name of its species. */
const formLabels = (pokemonBySlug) =>
  Object.fromEntries([...pokemonBySlug.values()].flatMap(({ forms }) => forms.map(({ slug, label }) => [slug, label])))

// The other abilities are those of Pokémon Conquest.
const isMainSeries = (ability) => ability.is_main_series === 1

/** `{ slug: English name }` for the rows of a table; the ones without a name are left out and reported. */
async function namesBySlug(table, names, test = () => true) {
  const rows = (await loadCsv(table)).rows.filter(test)
  // By name first: PokéAPI has two rows `roseli-berry`, only one of them with a name.
  const named = rows.filter((row) => names.has(row.id))
  const content = Object.fromEntries(named.map((row) => [row.identifier, names.get(row.id)]))
  const unnamed = rows.map((row) => row.identifier).filter((slug) => !(slug in content))
  if (unnamed.length) warn(`${table} without an English name in PokéAPI: ${unnamed.join(', ')}`)
  return content
}

/**
 * `{ "<slug>": { short, full }, "<slug>@<vgSlug>": note }`: a note tells how the ability worked before that version group,
 * as in move-effects.json. Blank lines separate the paragraphs of `full`; Forewarn has a Markdown table there.
 */
async function buildAbilityEffects() {
  const { rows, byId } = await loadCsv('abilities')
  const vgs = (await loadCsv('version_groups')).byId
  const shortTexts = await englishTexts('ability_prose', 'short_effect')
  const fullTexts = await englishTexts('ability_prose', 'effect')
  const noteTexts = await englishTexts('ability_changelog_prose', 'effect')
  const effects = rows.filter(isMainSeries).map(({ id, identifier: slug }) => {
    const full = fullTexts.get(id).trim()
    return [slug, { short: slug === BROKEN_SHORT_TEXT ? full : shortTexts.get(id).trim(), full }]
  })
  const notes = (await loadCsv('ability_changelog')).rows.map(({ id, ability_id, changed_in_version_group_id: vg }) => [
    `${byId.get(ability_id).identifier}@${vgs.get(vg).identifier}`,
    noteTexts.get(id).trim(),
  ])
  log(`  ability effects: ${effects.length} and ${notes.length} notes about older games`)
  return Object.fromEntries([...effects, ...notes])
}

/** Path in the data tree → content, for i18n/ru: the committed Russian sources as they are. */
export async function buildRussianTexts() {
  const files = new Map()
  for (const [name, source] of Object.entries(RU_FILES)) files.set(`i18n/ru/${name}.json`, await loadRu(source))
  return files
}
