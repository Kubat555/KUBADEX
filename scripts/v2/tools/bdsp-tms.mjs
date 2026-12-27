// One-off network tool: the 100 TMs of Brilliant Diamond/Shining Pearl → scripts/sources/manual/bdsp-tms.json.
// PokéAPI has only 17 of them. Run it again only after changing the revision here and in SOURCES.md:
//
//   node scripts/v2/tools/bdsp-tms.mjs
import path from 'node:path'
import { loadCsv } from '../csv.mjs'
import { loadWikitext } from '../lib/bulbapedia.mjs'
import { writeFileAtomic } from '../lib/cache.mjs'
import { BuildError, log } from '../lib/log.mjs'
import { MANUAL_DIR } from '../lib/paths.mjs'

const PAGE = { title: 'List of TMs in Pokémon Brilliant Diamond and Shining Pearl', revid: 4555033 }
const VG = 'brilliant-diamond-shining-pearl'
const TM_COUNT = 100
const ENGLISH = 9
const MACHINE = 4 // pokemon_move_methods

async function main() {
  const wikitext = await loadWikitext(PAGE)
  const moves = (await loadCsv('moves')).byId
  const moveIdByName = new Map(
    (await loadCsv('move_names')).rows.filter((r) => r.local_language_id === ENGLISH).map((r) => [r.name, r.move_id]),
  )

  // {{tmlist/loc8|01|Focus Punch|Fighting|…}}, in the order of the TM numbers.
  const tms = wikitext.split('\n').filter((line) => line.includes('{{tmlist/')).map((line) => {
    const [, number, name] = line.match(/^\{\{tmlist\/loc8\|(\d+)\|([^|{}[\]]+)\|/) ?? []
    if (!moveIdByName.has(name)) throw new BuildError(`Row not recognised: ${line.slice(0, 100)}`)
    return { number: Number(number), moveId: moveIdByName.get(name) }
  })
  await check(tms)

  const rows = tms.map(({ number, moveId }) => {
    return `  { "tm": "tm${String(number).padStart(2, '0')}", "move": "${moves.get(moveId).identifier}" }`
  })
  await writeFileAtomic(path.join(MANUAL_DIR, 'bdsp-tms.json'), `[\n${rows.join(',\n')}\n]\n`)
  log(`  bdsp-tms.json: ${rows.length} TMs`)
}

async function check(tms) {
  const moves = (await loadCsv('moves')).byId
  const problems = []
  if (tms.length !== TM_COUNT) problems.push(`${tms.length} rows instead of ${TM_COUNT}`)
  tms.forEach(({ number }, i) => {
    if (number !== i + 1) problems.push(`row ${i + 1} is TM ${number}`)
  })
  const listed = new Set(tms.map((tm) => tm.moveId))
  if (listed.size !== tms.length) problems.push('a move is there twice')

  // PokéAPI knows which moves the Pokémon learn by machine here, and the number of 17 TMs (93–100 as hm01–hm08).
  const vgId = (await loadCsv('version_groups')).rows.find((vg) => vg.identifier === VG).id
  const learned = new Set()
  for (const row of (await loadCsv('pokemon_moves')).rows) {
    if (row.version_group_id === vgId && row.pokemon_move_method_id === MACHINE) learned.add(row.move_id)
  }
  const different = [...listed.symmetricDifference(learned)]
  if (different.length) {
    problems.push(`only here or only in pokemon_moves: ${different.map((id) => moves.get(id).identifier).join(', ')}`)
  }
  for (const { version_group_id, machine_number, move_id } of (await loadCsv('machines')).rows) {
    if (version_group_id !== vgId || tms[machine_number - 1]?.moveId === move_id) continue
    problems.push(`TM ${machine_number} is ${moves.get(move_id).identifier} in machines`)
  }
  if (problems.length) throw new BuildError(`${PAGE.title}:\n  - ${problems.join('\n  - ')}`)
}

main().catch((err) => {
  console.error(err instanceof BuildError ? `\n${err.message}` : err)
  process.exitCode = 1
})
