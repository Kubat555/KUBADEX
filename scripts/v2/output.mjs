// Reads the finished public/data/v2 and src/data/v2 back from the disk, for the checks (check.mjs) and the report
// (report.mjs).
import fs from 'node:fs/promises'
import path from 'node:path'
import { evolutionsIn } from './evolution.mjs'
import { listFiles } from './lib/files.mjs'
import { BuildError } from './lib/log.mjs'
import { OUT_APP, OUT_DATA, ROOT } from './lib/paths.mjs'

const STATS_GEN1 = ['hp', 'atk', 'def', 'special', 'spe']

/** The content of the data trees by folder, and the questions that the checks and the report ask about it. */
export async function loadOutput() {
  const json = await readTree(OUT_DATA)
  const app = await readTree(OUT_APP)
  // Name without ".json" → content, for the files directly in a folder.
  const folder = (dir) =>
    new Map([...json].filter(([file]) => path.dirname(file) === dir).map(([file, data]) => [path.basename(file, '.json'), data]))

  const meta = json.get('meta.json')
  const pokemon = folder('pokemon')
  // Species id → content of the file of its default Pokémon.
  const defaultOf = new Map([...pokemon.values()].filter((entry) => entry.isDefault).map((entry) => [entry.species, entry]))
  const { cols, rows } = json.get('index.json')
  const index = rows.map((row) => Object.fromEntries(cols.map((col, i) => [col, row[i] ?? null])))

  const vgBySlug = new Map(meta.versionGroups.map((vg) => [vg.slug, vg]))
  const orderOf = (vg) => vgBySlug.get(vg)?.order
  /** The version groups of a cartridge: its own one and its DLC. */
  const vgsOf = ({ vg }) => meta.versionGroups.filter(({ slug, dlcOf }) => slug === vg || dlcOf === vg).map(({ slug }) => slug)
  /** `row` of the index: is the Pokémon in this version group? */
  const isIn = (row, vg) => Math.floor(row.avail / 2 ** (orderOf(vg) - 1)) % 2 === 1
  const rowsIn = (vgs) => index.filter((row) => vgs.some((vg) => isIn(row, vg)))

  const allForms = [...defaultOf.values()].flatMap((entry) => entry.forms)
  const battleForms = new Set(allForms.filter((form) => form.battleOnly).map((form) => form.slug))

  return {
    meta,
    games: app.get('games.json'),
    index,
    pokemon,
    defaultOf,
    dex: folder('dex'),
    moves: new Map([...folder('moves')].map(([vg, moves]) => [vg, readMoves(moves, meta)])),
    learners: folder('learners'),
    locations: folder('locations'),
    en: folder('text/en'),
    ru: folder('i18n/ru'),
    orderOf,
    vgsOf,
    isIn,
    /** Rows of the index for the Pokémon of a cartridge; National has all. */
    rowsOf: (cartridge) => (cartridge.versions ? rowsIn(vgsOf(cartridge)) : index),
    /** Species ids in some version groups. Battle forms do not count: a new Mega does not bring its species to the DLC. */
    speciesIn: (vgs) => new Set(rowsIn(vgs).filter((row) => !battleForms.has(row.slug)).map((row) => row.species)),
    /** The ways to evolve from one species to another that work in a cartridge. */
    waysIn: ({ vg, regions }, from, to) =>
      evolutionsIn(defaultOf.get(to).evolution.edges, { order: orderOf(vg), regions }).filter(
        (edge) => edge.from === from && edge.to === to,
      ),
    /** `{ types, abilities, hiddenAbility, hp, atk, … }` of a Pokémon in one game, by name; the hidden one is in both. */
    pokemonIn: (slug, vg) => pokemon.has(slug) && valuesInEra(pokemon.get(slug), vgBySlug.get(vg), meta),
  }
}

/** Path in the tree → content. */
async function readTree(dir) {
  const files = await listFiles(dir)
  if (!files.length) {
    throw new BuildError(`There is no ${path.relative(ROOT, dir)}. Build it first: npm run data:v2 -- --only=data`)
  }
  const json = new Map()
  for (const { file } of files) json.set(file, JSON.parse(await fs.readFile(path.join(dir, file), 'utf8')))
  return json
}

/** Content of moves/<vg>.json → Map of slug → the values by name. */
function readMoves(moves, meta) {
  return new Map(
    Object.entries(moves).map(([id, row]) => {
      const [slug, type, category, power, accuracy, pp, , effect, , , tm, effectNote] = row
      // A missing value is null in the middle of a row and left out at its end.
      const orNull = (value) => value ?? null
      return [
        slug,
        {
          id: Number(id),
          type: meta.types[type],
          category,
          power: orNull(power),
          accuracy: orNull(accuracy),
          pp: orNull(pp),
          effect: orNull(effect),
          tm: orNull(tm),
          notes: effectNote ?? [],
        },
      ]
    }),
  )
}

function valuesInEra(pokemon, vg, meta) {
  // The lists go from the oldest value to the newest one, `until` is the last generation of each.
  const inEra = (key) => (pokemon[`${key}Past`]?.find(({ until }) => vg.gen <= until) ?? pokemon)[key]
  const stats = pokemon.statsBy?.find(({ vgs }) => vgs.includes(vg.slug))?.stats ?? inEra('stats')
  const names = stats.length === STATS_GEN1.length ? STATS_GEN1 : meta.stats
  return {
    types: inEra('types').map((type) => meta.types[type]),
    abilities: inEra('abilities').map((ability) => ability.slug),
    hiddenAbility: inEra('abilities').find((ability) => ability.hidden)?.slug,
    ...Object.fromEntries(names.map((name, i) => [name, stats[i]])),
  }
}
