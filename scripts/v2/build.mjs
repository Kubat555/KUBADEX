// Data and media build v2: pinned sources → public/data/v2, src/data/v2 and public/media/v2.
//
//   npm run data:v2                            all phases
//   npm run data:v2 -- --only=data,check       some phases (they always run in the order below)
//   npm run data:v2 -- --offline               no network; fails if the source cache has gaps
//
// Only the `sources` phase uses the network. The others work from its cache and check it first; `media` also reads the dexes
// that `data` has written.
import { parseArgs } from 'node:util'
import { checkBuild } from './check.mjs'
import { loadCsv } from './csv.mjs'
import { buildEncounters } from './encounters.mjs'
import { buildAppData, buildMeta } from './games.mjs'
import { buildIndex, buildRussianTexts, buildTexts } from './index.mjs'
import { BuildError, log, phase } from './lib/log.mjs'
import { OUT_APP, OUT_DATA, OUT_MEDIA } from './lib/paths.mjs'
import { recoverTree, writeTree } from './lib/write.mjs'
import { buildMedia } from './media/manifest.mjs'
import { buildMoves } from './moves.mjs'
import { buildPokemon } from './pokemon.mjs'
import { PINS, countSourceFiles, ensure } from './sources.mjs'

// In build order: phase → async (sources) => void, where `sources` is the result of ensure().
const PHASES = {
  sources: reportSources,
  data: buildData,
  media: buildMedia,
  check: checkBuild,
}

async function main() {
  const { only, offline } = readFlags()
  for (const dir of [OUT_DATA, OUT_APP, OUT_MEDIA]) await recoverTree(dir)

  let sources
  for (const name of only) {
    await phase(name, async () => {
      sources ??= await ensure({ offline: offline || name !== 'sources' })
      await PHASES[name](sources)
    })
  }
}

function readFlags() {
  const names = Object.keys(PHASES)
  let values
  try {
    values = parseArgs({ options: { only: { type: 'string' }, offline: { type: 'boolean', default: false } } }).values
  } catch (err) {
    throw new BuildError(err.message)
  }
  const wanted = values.only === undefined ? names : values.only.split(',')
  const unknown = wanted.filter((name) => !names.includes(name))
  if (unknown.length) throw new BuildError(`Unknown phase "${unknown.join(', ')}". Phases: ${names.join(', ')}`)
  return { only: names.filter((name) => wanted.includes(name)), offline: values.offline }
}

async function reportSources({ showdown, built }) {
  const files = await countSourceFiles()
  for (const [name, count] of Object.entries(files)) log(`  ${name} @ ${PINS[name].slice(0, 8)}: ${count} files`)
  log(`  data date: ${built}`)
  for (const table of ['pokemon_species', 'pokemon', 'pokemon_forms', 'version_groups', 'versions', 'pokedexes']) {
    log(`  ${table}: ${(await loadCsv(table)).rows.length}`)
  }
  log(`  showdown @ ${PINS.showdown}: learnsets ${Object.keys(showdown.learnsets).length} keys, formats-data ${Object.keys(showdown.formatsData).length} keys`)
  log('  ffmpeg: found, with libmp3lame')
}

/** Builds every part of public/data/v2 and src/data/v2, then replaces the trees. */
async function buildData(sources) {
  const { meta, dexFiles } = await buildMeta(sources)
  const { movesByVg, learnersByVg, movesEn, effectsEn } = await buildMoves({ ...sources, meta, dexFiles })
  const { locationFiles, byPokemon } = await buildEncounters({ meta })
  const { pokemonBySlug } = await buildPokemon({ meta, learnersByVg, encountersByPokemon: byPokemon })
  const index = await buildIndex({ meta, dexFiles, learnersByVg, pokemonBySlug })
  await writeTree(
    OUT_DATA,
    new Map([
      ['meta.json', meta],
      ['index.json', index],
      ...dexFiles,
      ...filesIn('moves', movesByVg),
      ...filesIn('learners', learnersByVg),
      ...locationFiles,
      ...filesIn('pokemon', pokemonBySlug),
      ['text/en/moves.json', movesEn],
      ['text/en/move-effects.json', effectsEn],
      ...(await buildTexts({ pokemonBySlug })),
      ...(await buildRussianTexts()),
    ]),
  )
  await writeTree(OUT_APP, buildAppData({ meta, pokemonBySlug }))
}

/** Map of name → content as entries for writeTree: `<dir>/<name>.json`. */
const filesIn = (dir, byName) => [...byName].map(([name, content]) => [`${dir}/${name}.json`, content])

main().catch((err) => {
  console.error(err instanceof BuildError ? `\n${err.message}` : err)
  process.exitCode = 1
})
