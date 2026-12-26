// scripts/.cache/v2/report.md: what the sources do not have, and the choices of the build that a person should look through.
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { loadCsv } from './csv.mjs'
import { loadManual } from './lib/manual.mjs'
import { findSprites, loadMediaSlugs } from './media/slugs.mjs'
import { PICTURE_DIRS } from './sources.mjs'

const ZA_VGS = ['legends-za', 'mega-dimension']

// A place that serves more Pokémon than this shows only their number.
const MAX_NAMES = 20

const MACHINE = 1 // `method` of a learnset row

// A pair with more ways to evolve in one game (Milcery has 63) is shown as a number.
const MAX_WAYS = 6

/**
 * The text of the report. `out`: the output as check.mjs reads it; `checks`: the results; `media`: how pictures and cries
 * were found, or null; `size`: `{ index, files }`, bytes of index.json in gzip and all files of public/; `sources`: the
 * result of ensure().
 */
export async function buildReport({ out, checks, media, size, sources }) {
  const { rows: allSpecies } = await loadCsv('pokemon_species')
  const speciesSlug = new Map(allSpecies.map((species) => [species.id, species.identifier]))
  // One cartridge for each version group: the two versions of a game evolve and teach alike.
  const games = [...new Map(out.meta.cartridges.filter((game) => game.versions).map((game) => [game.vg, game])).values()]
  const context = { out, speciesSlug, allSpecies, games }
  return [
    '# Data build v2: report',
    `PokéAPI of ${out.meta.built}. Written by the \`check\` phase, do not edit.`,
    checksSection(checks, size),
    filesSection(size),
    media ? mediaSection(media) : '',
    '# Gaps of the sources',
    await encountersSection(context),
    textsSection(context),
    await machinesSection(context),
    learnsetsSection(context),
    await valuesSection(context),
    await namesSection(context),
    await spritesSection(sources),
    '# Choices of the build',
    await impossibleSection(context),
    evolutionSection(context),
    notesSection(context),
    await showdownSection(context, sources.showdown),
  ]
    .filter(Boolean)
    .join('\n\n')
    .concat('\n')
}

// --- Markdown ---

const section = (title, ...parts) => [`## ${title}`, ...parts.filter(Boolean)].join('\n\n')
const bullets = (items) => items.map((item) => `- ${item}`).join('\n')
const cell = (value) => String(value).replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ')
const line = (cells) => `| ${cells.map(cell).join(' | ')} |`
const table = (head, rows) => [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n')
/** `3: a, b, c` or `none` */
const listed = (items) => (items.length ? `${items.length}: ${items.join(', ')}` : 'none')

const megabytes = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`

function checksSection({ count, errors }, { index }) {
  return section(
    'Checks',
    bullets([`${count} checks, ${errors.length} errors`, `\`index.json\`: ${(index / 1000).toFixed(1)} KB gzip`]),
    errors.length && `Errors:\n\n${bullets(errors)}`,
  )
}

/** Files and megabytes of public/ by folder: those of v2 one by one, those of v1 whole. */
function filesSection({ files }) {
  const folderOf = ({ file }) => {
    const dirs = path.dirname(file).split(path.sep)
    return dirs.slice(0, dirs[1] === 'v2' ? 3 : 1).join('/')
  }
  const row = (name, list) => {
    const sizes = list.map(({ size }) => size)
    const total = sizes.reduce((sum, size) => sum + size, 0)
    return [name, list.length, megabytes(total), `${(Math.max(...sizes) / 1000).toFixed(1)} KB`]
  }
  const folders = [...Map.groupBy(files, folderOf)].sort(([a], [b]) => (a < b ? -1 : 1))
  return section(
    'Files in public/',
    'The folders without `v2` in their path belong to v1, `.` is `public/` itself.',
    table(
      ['Folder', 'Files', 'Size', 'Largest file'],
      [...folders.map(([folder, list]) => row(folder, list)), row('all', files)],
    ),
  )
}

/** Where the pictures and cries come from; the Pokémon are named where they are few. */
function mediaSection({ pairs, pictures, cries }) {
  const rows = (found) =>
    [...found].map(([place, list]) => {
      const slugs = [...new Set(list.map(({ slug }) => slug))]
      return [place, list.length, slugs.length > MAX_NAMES ? `${slugs.length} Pokémon` : slugs.join(', ')]
    })
  return section(
    'Pictures and cries',
    `${pairs} pairs of a cartridge and a Pokémon that it has.`,
    table(['Picture from', 'Pairs', 'Pokémon'], rows(pictures)),
    table(['Cry from', 'Pairs', 'Pokémon'], rows(cries)),
  )
}

// --- gaps ---

async function encountersSection({ out }) {
  const { meta, locations, index, rowsOf } = out
  const speciesOf = new Map(index.map((row) => [row.id, row.species]))
  const cartridges = meta.cartridges.filter((cartridge) => cartridge.versions)
  const rows = cartridges.map((cartridge) => {
    const { areas, enc } = locations.get(cartridge.slug)
    const met = new Set(enc.map(([, id]) => speciesOf.get(id))).size
    return [cartridge.slug, enc.length, areas.length, met, new Set(rowsOf(cartridge).map((row) => row.species)).size]
  })

  const over = cartridges.map(({ slug }) => [slug, over100(locations.get(slug).enc)]).filter(([, groups]) => groups.length)
  const overRows = over.map(([slug, groups]) => {
    const byMethod = Map.groupBy(groups, ({ method }) => meta.encounterMethods[method].slug)
    const methods = [...byMethod].map(([method, list]) => `${method} ${list.length}`).join(', ')
    return [slug, groups.length, methods, Math.max(...groups.map(({ sum }) => sum))]
  })

  const outside = cartridges.flatMap(({ slug, regions }) => {
    const areas = locations.get(slug).areas.filter((area) => !regions.includes(area.region))
    return areas.map((area) => `${area.slug} (${slug})`)
  })
  const regionless = (await loadCsv('locations')).rows.filter((location) => location.region_id === null)
  return section(
    'Encounters',
    `No encounters at all: ${listed(rows.filter(([, count]) => !count).map(([slug]) => slug))}.`,
    table(['Cartridge', 'Encounters', 'Areas', 'Species met', 'Species in the game'], rows),
    `Areas outside the regions of their game: ${listed(outside)}.`,
    `Places without a region: ${listed(regionless.map((location) => location.identifier))}.`,
    'Areas where the chances of one method add up to more than 100 %, rows with a condition not counted. Two known ' +
      'reasons: PokéAPI repeats rows (Super Rod in Silver) and has no time of day for Alola. Do not show such chances as ' +
      'parts of a whole.',
    table(['Cartridge', 'Areas and methods', 'By method', 'Largest sum, %'], overRows),
  )
}

/** Area and method → sum of the chances that have no condition, where it is over 100 and not only sure ones (gifts). */
function over100(encounters) {
  const plain = encounters.filter(([, , , , , , conditions]) => !conditions)
  return [...Map.groupBy(plain, ([area, , method]) => `${area} ${method}`).values()]
    .map((rows) => ({
      method: rows[0][2],
      sum: rows.reduce((sum, [, , , , , chance]) => sum + chance, 0),
      sure: rows.every(([, , , , , chance]) => chance === 100),
    }))
    .filter(({ sum, sure }) => sum > 100 && !sure)
}

function textsSection({ out }) {
  const { meta, pokemon, rowsOf } = out
  const rows = meta.cartridges
    .filter((cartridge) => cartridge.versions)
    .map((cartridge) => {
      const here = [...new Set(rowsOf(cartridge).map((row) => row.species))]
      const texts = [...pokemon.values()].filter((entry) => entry.flavor[cartridge.slug])
      const withText = new Set(texts.map((entry) => entry.species))
      return [cartridge.slug, here.length, here.filter((id) => !withText.has(id)).length]
    })
    .filter(([, , without]) => without)
  return section(
    'Pokédex texts',
    'Species without a text of the game itself; the page takes the nearest game of `flavorOrder` and says so.',
    table(['Cartridge', 'Species in the game', 'Without a text'], rows),
  )
}

async function machinesSection({ out, games }) {
  const { byId: vgs } = await loadCsv('version_groups')
  const inPokeapi = Map.groupBy((await loadCsv('machines')).rows, (row) => vgs.get(row.version_group_id).identifier)
  const rows = games.map((game) => {
    const own = out.vgsOf(game)
    const moves = [...out.moves.get(game.vg).values()]
    const learned = own.flatMap((vg) => Object.entries(out.learners.get(vg) ?? {}))
    const byMachine = learned.filter(([, learners]) => learners.some(([, method]) => method === MACHINE))
    const taught = new Set(byMachine.map(([id]) => Number(id)))
    return [
      game.vg,
      own.map((vg) => inPokeapi.get(vg)?.length ?? 0).join(' + '),
      moves.filter((move) => move.tm).length,
      moves.filter((move) => !move.tm && taught.has(move.id)).length,
      moves.filter((move) => move.tm && !taught.has(move.id)).map((move) => move.tm).join(', ') || 'none',
    ]
  })
  return section(
    'Machines',
    'Rows of PokéAPI: the base game + its DLC, which can repeat the base game. Brilliant Diamond/Shining Pearl take all 100 ' +
      'machines from `bdsp-tms.json`; Legends: Arceus has none.',
    table(['Game', 'Rows in PokéAPI', 'Machines', 'Moves taught by an unknown machine', 'Machines that nobody uses'], rows),
  )
}

function learnsetsSection({ out, games }) {
  const { meta, pokemon, dex } = out
  const learnsIn = (slug, vgs) => vgs.some((vg) => pokemon.get(slug).learn[vg])
  const rows = games
    .map((game) => [game.vg, out.rowsOf(game).map((row) => row.slug).filter((slug) => !learnsIn(slug, out.vgsOf(game)))])
    .filter(([, slugs]) => slugs.length)
  const dexes = meta.versionGroups.filter((vg) => ZA_VGS.includes(vg.slug)).flatMap((vg) => vg.dexes)
  const inZa = new Set(dexes.flatMap((slug) => dex.get(slug)).map(([species]) => species))
  const left = [...pokemon.values()].filter(({ slug, species }) => inZa.has(species) && !learnsIn(slug, ZA_VGS))
  return section(
    'Learnsets',
    'Pokémon that are in the game without a learnset of their own, most of them battle forms:',
    table(['Game', 'Pokémon'], rows.map(([vg, slugs]) => [vg, listed(slugs)])),
    `Legends: Z-A, forms that Showdown does not have there, left out of the game: ${listed(left.map((entry) => entry.slug))}.`,
  )
}

async function valuesSection({ out }) {
  const { rows: abilities } = await loadCsv('pokemon_abilities')
  const withAbilities = new Set(abilities.map((row) => row.pokemon_id))
  const all = [...out.pokemon.values()].sort((a, b) => a.id - b.id)
  const slugs = (test) => listed(all.filter(test).map((entry) => entry.slug))
  const effectless = [...out.moves.values()].flatMap((moves) => [...moves].filter(([, move]) => move.effect === null))
  return section(
    'Values',
    bullets([
      `No base experience and EV yield: ${slugs((entry) => !entry.baseExp.length)}.`,
      `No abilities, those of the default form are used: ${slugs((entry) => !withAbilities.has(entry.id))}.`,
      `Moves without an effect text: ${listed([...new Set(effectless.map(([slug]) => slug))])}.`,
      'Egg groups are those of today in every game: PokéAPI has no history. They changed in Generation VIII for the families of ' +
        'Ralts, Trapinch, Hawlucha, Bergmite and Noibat.',
    ]),
  )
}

async function namesSection({ out }) {
  const { meta, locations, defaultOf, en, ru } = out
  const forms = [...defaultOf.values()].flatMap((entry) => entry.forms.filter((form) => !form.label && form.slug !== entry.slug))
  const areas = [...locations.values()].flatMap((file) => file.areas).filter((area) => !area.en)
  const conditions = meta.encounterConditionValues.filter((value) => !value.en)
  /** For a table with a file of the same name in text/en. */
  const unnamed = async (name) =>
    (await loadCsv(name)).rows.map((row) => row.identifier).filter((slug) => !en.get(name)[slug])
  const speciesWithout = (file) => Object.keys(en.get('names')).filter((id) => !ru.get(file)?.[id]).map((id) => `#${id}`)
  return section(
    'Names',
    'English:',
    bullets([
      `forms: ${listed(forms.map((form) => form.slug))}`,
      `areas: ${listed([...new Set(areas.map((area) => area.slug))])}`,
      `locations: ${listed(await unnamed('locations'))}`,
      `items: ${listed(await unnamed('items'))}`,
      `conditions of encounters: ${listed(conditions.map((value) => value.slug))}`,
    ]),
    'Russian, where the English one is shown:',
    bullets([
      `species: ${listed(speciesWithout('names'))}`,
      `categories of species: ${listed(speciesWithout('genus'))}`,
      `types: ${listed(meta.types.filter((type) => !ru.get('types')?.[type]))}`,
      `regions: ${listed(meta.regions.filter((region) => !region.ru).map((region) => region.slug))}`,
    ]),
  )
}

/** Sprite files that no picture is made of. */
async function spritesSection({ spritesDir }) {
  const slugs = await loadMediaSlugs()
  const rows = []
  for (const dir of PICTURE_DIRS) {
    const { ignored } = await findSprites(path.join(spritesDir, dir), slugs)
    if (ignored.length) rows.push([path.posix.join('sprites/pokemon', dir), ignored.join(', ')])
  }
  return section(
    'Sprite files left out',
    'Their names belong to no Pokémon or form (eggs, placeholders, beta sprites), or the picture is a wrong one: `WRONG` in ' +
      '`scripts/v2/media/slugs.mjs`.',
    table(['Folder', 'Files'], rows),
  )
}

// --- choices ---

/** For each game the evolutions between two of its species: `[{ game, from, to, ways }]`, `from` and `to` are species ids. */
function evolutionsByGame({ out, allSpecies, games }) {
  return games.flatMap((game) => {
    const here = out.speciesIn(out.vgsOf(game))
    return allSpecies
      .filter(({ id, evolves_from_species_id: from }) => here.has(id) && here.has(from))
      .map(({ id: to, evolves_from_species_id: from }) => ({ game, from, to, ways: out.waysIn(game, from, to) }))
  })
}

/** PokéAPI has no newer row for these evolutions, so the way of an older game stays in effect. */
async function impossibleSection(context) {
  const { meta } = context.out
  const rulesetOf = new Map(meta.versionGroups.map((vg) => [vg.slug, meta.rulesets[vg.ruleset]]))
  const { byId: regions } = await loadCsv('regions')
  const regionOf = new Map(
    (await loadCsv('locations')).rows.map((location) => [location.identifier, regions.get(location.region_id)?.identifier]),
  )
  const isPossible = ({ location, heldItem }, game) =>
    (!location || game.regions.includes(regionOf.get(location))) && (!heldItem || rulesetOf.get(game.vg).heldItems)
  const rows = evolutionsByGame(context)
    .map((entry) => ({ ...entry, wrong: entry.ways.filter((way) => !isPossible(way, entry.game)) }))
    .filter(({ wrong }) => wrong.length)
    .map(({ game, to, ways, wrong }) => {
      return [game.vg, context.speciesSlug.get(to), wrong.map(describe).join('; '), wrong.length < ways.length ? 'yes' : 'no']
    })
  return section(
    'Evolutions with a condition that the game does not have',
    'A place in another region, or a held item in a game without held items. PokéAPI has no other row for these games.',
    table(['Game', 'Evolves into', 'Way', 'Is there another way'], rows),
  )
}

/** The pairs with several rows in PokéAPI and the rows in effect in each game, neighbouring games with one choice together. */
function evolutionSection(context) {
  const { out, speciesSlug } = context
  const groups = new Map() // pair → [{ games, ways }]
  for (const { game, from, to, ways } of evolutionsByGame(context)) {
    const all = out.defaultOf.get(to).evolution.edges.filter((edge) => edge.from === from && edge.to === to)
    if (all.length < 2) continue
    const pair = `${speciesSlug.get(from)} → ${speciesSlug.get(to)} (${all.length})`
    if (!groups.has(pair)) groups.set(pair, [])
    const last = groups.get(pair).at(-1)
    if (last && isDeepStrictEqual(last.ways, ways)) last.games.push(game.vg)
    else groups.get(pair).push({ games: [game.vg], ways })
  }
  const rows = [...groups].flatMap(([pair, choices]) =>
    choices.map(({ games, ways }, i) => [
      i ? '' : pair,
      games.join(', '),
      ways.length > MAX_WAYS ? `${ways.length} ways` : ways.map(describe).join('; '),
    ]),
  )
  return section(
    'Evolutions with several rows in PokéAPI',
    `${groups.size} pairs, with the number of rows, and the ways in effect in each game that has both species. ` +
      'A way from a form that the game does not have is listed too (Alolan Rattata in Brilliant Diamond/Shining Pearl).',
    table(['Pair', 'Games', 'Ways'], rows),
  )
}

/** `level-up, minLevel 20, timeOfDay night, toForm raticate-alola` */
function describe({ from, to, since, until, trigger, ...conditions }) {
  return [trigger, ...Object.entries(conditions).map(([key, value]) => (value === true ? key : `${key} ${value}`))].join(', ')
}

function notesSection({ out }) {
  const { moves, en, orderOf } = out
  const vgs = [...moves.keys()].sort((a, b) => orderOf(a) - orderOf(b))
  const texts = Object.entries(en.get('move-effects')).filter(([key]) => key.includes('@'))
  const rows = texts.map(([key, text]) => {
    const withNote = (vg) => [...moves.get(vg)].filter(([, move]) => move.notes.includes(key)).map(([slug]) => slug)
    const games = vgs.filter((vg) => withNote(vg).length)
    const older = vgs.filter((vg) => orderOf(vg) < orderOf(key.split('@')[1]))
    const names = [...new Set(games.flatMap(withNote))]
    const where = isDeepStrictEqual(games, older) ? 'all older games' : games.join(', ') || 'no game'
    return [key, where, names.join(', '), text]
  })
  return section(
    'Notes about move effects',
    'The key is `<effect>@<game>`. A note tells how the effect worked **before** that game, so it belongs to the older games. ' +
      'Where a move of that effect came later or had another effect, not all of them have it.',
    table(['Note', 'Games', 'Moves', 'Text'], rows),
  )
}

async function showdownSection({ out }, { learnsets }) {
  const keys = await loadManual('showdown-keys')
  const slugOf = new Map([...out.pokemon.keys()].map((slug) => [slug.replace(/[^a-z0-9]/g, ''), slug]))
  const empty = Object.entries(learnsets).filter(([, { learnset }]) => !Object.keys(learnset ?? {}).length)
  const rows = empty.map(([key]) => {
    const pokemon = out.pokemon.get(keys[key] ?? slugOf.get(key))
    if (!pokemon) return [key, `${keys[key]}: a cosmetic form, it goes with its Pokémon`]
    const count = ZA_VGS.flatMap((vg) => pokemon.learn[vg] ?? []).length
    return [key, `${pokemon.slug}: ${count} rows, those of its species`]
  })
  return section('Showdown entries without a learnset', table(['Key', 'In the output'], rows))
}
