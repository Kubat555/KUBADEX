// Lazy loader for the pinned PokéAPI CSV tables (any file of data/v2/csv, by name without ".csv").
import fs from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'csv-parse/sync'
import { BuildError } from './lib/log.mjs'
import { CSV_DIR } from './lib/paths.mjs'

export const ENGLISH = 9 // languages.csv

const tables = new Map()

/**
 * Loads a table once per process: `{ rows, byId }`. `rows` are objects by column name in file order; `byId` maps
 * the `id` column to its row (null when the table has no `id`). Rows are shared between modules: do not change them.
 *
 * A column where every filled value is an integer comes as numbers, any other column as strings; an empty cell is null.
 */
export function loadCsv(name) {
  if (!tables.has(name)) tables.set(name, readTable(name))
  return tables.get(name)
}

async function readTable(name) {
  const file = path.join(CSV_DIR, `${name}.csv`)
  let text
  try {
    text = await fs.readFile(file)
  } catch (err) {
    if (err.code === 'ENOENT') throw new BuildError(`No table "${name}" in the PokéAPI CSV: ${file}`)
    throw err
  }
  // ltrim: some rows have a space after the comma, even before an opening quote (ability_prose, Power Spot).
  const [header, ...records] = parse(text, { bom: true, ltrim: true })
  const numeric = header.map((_, i) => records.every((r) => r[i] === '' || isInteger(r[i])))
  const rows = records.map((r) => {
    const row = {}
    for (let i = 0; i < header.length; i++) {
      row[header[i]] = r[i] === '' ? null : numeric[i] ? Number(r[i]) : r[i]
    }
    return row
  })
  return { rows, byId: header.includes('id') ? new Map(rows.map((row) => [row.id, row])) : null }
}

/** English texts of a `*_names` or `*_prose` table: Map id → text. The id is the first column. */
export async function englishTexts(table, column = 'name') {
  const rows = (await loadCsv(table)).rows.filter((row) => row.local_language_id === ENGLISH)
  const [idColumn] = Object.keys(rows[0])
  return new Map(rows.map((row) => [row[idColumn], row[column]]))
}

// No leading zeros: "007" is a code, not a number.
const isInteger = (s) => /^(0|-?[1-9]\d*)$/.test(s) && Number.isSafeInteger(Number(s))
