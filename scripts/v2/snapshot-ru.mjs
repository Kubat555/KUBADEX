// One-off network tool: official Russian names → scripts/sources/ru/*.json. Species names come from Bulbapedia, the rest
// from the texts of Pokémon GO. Run it again only after changing a pin here and in SOURCES.md:
//
//   node scripts/v2/snapshot-ru.mjs
//
// It writes nothing unless every check passes. The GO files stay in the cache: only single names are published.
import fs from 'node:fs/promises'
import path from 'node:path'
import { loadCsv } from './csv.mjs'
import { loadWikitext } from './lib/bulbapedia.mjs'
import { exists, writeFileAtomic } from './lib/cache.mjs'
import { sha256 } from './lib/hash.mjs'
import { BuildError, log } from './lib/log.mjs'
import { CACHE, RU_DIR } from './lib/paths.mjs'

const NAMES_PAGE = { title: 'List of Russian Pokémon names', revid: 4640552 }

const GO_COMMIT = 'b0ab93f8c00bb6d7e5d099f9b9117fcaa33431b5'
const GO_URL = `https://raw.githubusercontent.com/PokeMiners/pogo_assets/${GO_COMMIT}/Texts/Latest%20APK/JSON/`
const GO_FILES = {
  ru: { file: 'i18n_russian.json', sha256: 'acccab046b6666986c3c135fddbbcdf81fc3d9d62c1ae6f7ea73db961292865b' },
  en: { file: 'i18n_english.json', sha256: '522e2ed4690eac3dd1afd14be168c6ce883085be4f606182f84fa0196be3a473' },
}

const LAST_GO_SPECIES = 1008 // names and categories of later species are not in GO at this commit
const WITHOUT_NAME = [1009, 1010] // Walking Wake, Iron Leaves: no official Russian name

// Region slug → key in GO: the medals for the Pokédex of each region. `region_kanto` is the real Kantō of Japan.
const REGION_KEYS = {
  kanto: 'badge_pokedex_entries_title',
  johto: 'badge_pokedex_entries_gen2_title',
  hoenn: 'badge_pokedex_entries_gen3_title',
  sinnoh: 'badge_pokedex_entries_gen4_title',
  unova: 'badge_pokedex_entries_gen5_title',
  kalos: 'badge_pokedex_entries_gen6_title',
  alola: 'badge_pokedex_entries_gen7_title',
  galar: 'badge_pokedex_entries_gen8_title',
  hisui: 'badge_pokedex_entries_gen8a_title',
  paldea: 'badge_pokedex_entries_gen9_title',
}

// Gimmighoul: the category in GO is that of its Roaming Form, the one in PokéAPI that of the Chest Form.
const OTHER_EN_GENUS = { 999: 'Coin Hunter Pokémon' }

// The only Russian texts where a Latin letter is right.
const LATIN_TEXTS = ['Поригон-Z', 'Атака X', 'Защита X']

const ENGLISH = 9

const problems = []

async function main() {
  const wikitext = await loadWikitext(NAMES_PAGE)
  const go = { ru: await loadGo(GO_FILES.ru), en: await loadGo(GO_FILES.en) }
  const genus = await readGenus(go)
  const files = {
    'species.json': await readSpecies(wikitext, go),
    'genus.json': { ...genus.species, ...genus.formsRu },
    'types.json': await readTypes(go),
    'regions.json': await readRegions(go),
    'moves-hint.json': await readHints('moves', 'move_names', /^move_name_\d{4}$/, go),
    'items-hint.json': await readHints('items', 'item_names', /^item_\w+_name$/, go),
  }
  for (const [name, entries] of Object.entries(files)) checkTexts(name, entries)
  if (problems.length) throw new BuildError(`Nothing written:\n  - ${problems.join('\n  - ')}`)

  files['genus-en-forms.json'] = genus.formsEn
  for (const [name, entries] of Object.entries(files)) {
    await writeFileAtomic(path.join(RU_DIR, name), `${JSON.stringify(entries, null, 2)}\n`)
    log(`  ${name}: ${Object.keys(entries).length}`)
  }
}

/** One text file of GO as a Map; downloaded once, then read from the cache. */
async function loadGo({ file, sha256: expected }) {
  const cached = path.join(CACHE, 'pogo', GO_COMMIT, file)
  log(`  Pokémon GO ${file} @ ${GO_COMMIT.slice(0, 8)}`)
  if (!(await exists(cached))) {
    const res = await fetch(GO_URL + file)
    if (!res.ok) throw new BuildError(`HTTP ${res.status} for ${GO_URL}${file}`)
    await writeFileAtomic(cached, Buffer.from(await res.arrayBuffer()))
  }
  const body = await fs.readFile(cached)
  const actual = sha256(body)
  if (actual !== expected) {
    throw new BuildError(`${cached}: sha256 ${actual}, pinned ${expected}. Delete the file to download it again.`)
  }

  const { data } = JSON.parse(body) // [key, text, key, text, …]
  const texts = new Map()
  for (let i = 0; i < data.length; i += 2) texts.set(data[i], data[i + 1].trim())
  return texts
}

// --- species names ---

/** `{ speciesId: name }` from Bulbapedia; up to LAST_GO_SPECIES each one must be the same in GO. */
async function readSpecies(wikitext, go) {
  const english = await englishTexts('pokemon_species_names')
  const names = {}
  for (const line of wikitext.split('\n').filter((l) => l.startsWith('{{Lop/foreign|'))) {
    // {{Lop/foreign|0001|Bulbasaur|ru|Бульбазавр|Bul'bazavr}}
    const [, number, en, ru] = line.match(/^\{\{Lop\/foreign\|(\d{4})\|([^|{}]+)\|ru\|([^|{}]+)\|[^|{}]+\}\}$/) ?? []
    const id = Number(number)
    if (!ru || straight(english.get(id)) !== en || names[id]) problems.push(`species row not recognised: ${line}`)
    else names[id] = cyrillicO(ru.trim())
  }
  for (const id of english.keys()) {
    const has = id in names
    if (has === WITHOUT_NAME.includes(id)) problems.push(`#${id}: ${has ? 'a new' : 'no'} Russian name`)
    if (id > LAST_GO_SPECIES) continue
    const inGo = cyrillicO(go.ru.get(`pokemon_name_${pad(id)}`) ?? '')
    if (names[id] !== inGo) problems.push(`#${id}: "${names[id]}" on Bulbapedia, "${inGo}" in GO`)
  }
  return names
}

// GO writes three names with a Latin letter: Хо-Oх, Хакамо-o, Коммо-o.
const cyrillicO = (text) => text.replaceAll('o', 'о').replaceAll('O', 'О')

// --- categories ---

/**
 * Categories of species and of forms. A key in GO is `pokemon_category_<species>` or `pokemon_category_<species>_<form>`;
 * go-forms.json says which Pokémon `<species>_<form>` is. Eight species have only form keys: they take the category of
 * their default form. Forms are written only where one of them differs from its species, and then all that GO has.
 */
async function readGenus(go) {
  const slugs = JSON.parse(await fs.readFile(path.join(RU_DIR, 'go-forms.json'), 'utf8'))
  const pokemon = new Map((await loadCsv('pokemon')).rows.map((p) => [p.identifier, p]))
  const formKeys = [...go.ru.keys()].map((key) => key.match(/^pokemon_category_(\d{4}_\w+)$/)?.[1]).filter(Boolean)
  const strangers = new Set(formKeys).symmetricDifference(new Set(Object.keys(slugs)))
  if (strangers.size) problems.push(`only in GO or only in go-forms.json: ${[...strangers].join(', ')}`)

  const forms = Map.groupBy(formKeys.filter((key) => slugs[key]), (key) => Number(key.slice(0, 4)))
  const english = await englishTexts('pokemon_species_names', 'genus')
  const text = (key) => ({ ru: go.ru.get(`pokemon_category_${key}`), en: go.en.get(`pokemon_category_${key}`) })
  const result = { species: {}, formsRu: {}, formsEn: {} }
  for (let id = 1; id <= LAST_GO_SPECIES; id++) {
    const own = (forms.get(id) ?? []).map((key) => ({ key, slug: slugs[key], ...text(key) }))
    for (const { key, slug } of own) {
      if (pokemon.get(slug)?.species_id !== id) problems.push(`go-forms.json: ${key} is not "${slug}"`)
    }
    const defaultForm = own.find((form) => pokemon.get(form.slug)?.is_default)
    const base = go.ru.has(`pokemon_category_${pad(id)}`) ? text(pad(id)) : defaultForm
    if (!base) {
      problems.push(`#${id}: no category in GO`)
      continue
    }
    if (base.en !== (OTHER_EN_GENUS[id] ?? english.get(id))) {
      problems.push(`#${id}: "${base.en}" in GO, "${english.get(id)}" in PokéAPI`)
    }
    result.species[id] = base.ru
    if (own.every((form) => form.ru === base.ru && form.en === base.en)) continue
    for (const form of own) {
      setOnce(result.formsRu, form.slug, form.ru)
      setOnce(result.formsEn, form.slug, form.en)
    }
  }
  return result
}

// --- types, regions ---

/** `{ slug: name }` of the 18 types; Stellar has no Russian name. */
async function readTypes(go) {
  const names = await englishTexts('type_names')
  const types = (await loadCsv('types')).rows.filter((type) => type.id <= 18)
  return fromKeys(types, (slug) => `pokemon_type_${slug}`, names, go)
}

/** `{ slug: name }` of the 10 regions of the main games. */
async function readRegions(go) {
  const names = await englishTexts('region_names')
  const regions = (await loadCsv('regions')).rows.filter((region) => region.identifier !== 'orre')
  return fromKeys(regions, (slug) => REGION_KEYS[slug], names, go)
}

function fromKeys(rows, keyOf, english, go) {
  const names = {}
  for (const { id, identifier } of rows) {
    const key = keyOf(identifier)
    if (go.en.get(key) !== english.get(id)) problems.push(`${identifier}: "${key}" is "${go.en.get(key)}" in GO`)
    names[identifier] = go.ru.get(key)
  }
  return names
}

// --- hints ---

/**
 * `{ slug: Russian name }` for the moves or items that have the same English name in GO. Several keys of GO can be one
 * move (a fast and a charged one), and several items of PokéAPI can have one name (Great Ball of Legends: Arceus).
 */
async function readHints(table, namesTable, keys, go) {
  const slugs = (await loadCsv(table)).byId
  const idsByName = Map.groupBy(await englishTexts(namesTable), ([, name]) => straight(name))
  const byId = new Map()
  const unknown = new Set()
  let matched = 0
  for (const key of go.ru.keys()) {
    if (!keys.test(key)) continue
    const ids = idsByName.get(straight(go.en.get(key)))
    if (!ids) {
      unknown.add(go.en.get(key))
      continue
    }
    matched++
    for (const [id] of ids) {
      const known = byId.get(id)
      if (known && known !== go.ru.get(key)) problems.push(`${key}: "${go.ru.get(key)}", but also "${known}"`)
      byId.set(id, go.ru.get(key))
    }
  }
  log(`  ${table}: ${matched} texts of GO matched; not in PokéAPI: ${[...unknown].join(', ')}`)
  const inOrder = [...byId].sort(([a], [b]) => a - b)
  return Object.fromEntries(inOrder.map(([id, name]) => [slugs.get(id).identifier, name]))
}

// --- helpers ---

/** English texts of a `*_names` table of PokéAPI: Map id → text. The id is the first column. */
async function englishTexts(table, column = 'name') {
  const rows = (await loadCsv(table)).rows.filter((row) => row.local_language_id === ENGLISH)
  const [idColumn] = Object.keys(rows[0])
  return new Map(rows.map((row) => [row[idColumn], row[column]]))
}

/** A Russian text is there and has nothing but Cyrillic, digits and some signs: no Latin letters, no line breaks. */
function checkTexts(file, entries) {
  for (const [key, text] of Object.entries(entries)) {
    if (LATIN_TEXTS.includes(text)) continue
    if (!/^[А-ЯЁа-яё0-9♀♂.:' -]+$/.test(text ?? '')) problems.push(`${file}, ${key}: "${text}"`)
  }
}

function setOnce(target, key, value) {
  if (key in target && target[key] !== value) problems.push(`${key}: "${value}", but also "${target[key]}"`)
  target[key] = value
}

const pad = (id) => String(id).padStart(4, '0')

// PokéAPI writes Farfetch’d and King’s Rock with a curly apostrophe, the other sources with a straight one.
const straight = (text) => text?.replaceAll('’', "'")

main().catch((err) => {
  console.error(err instanceof BuildError ? `\n${err.message}` : err)
  process.exitCode = 1
})
