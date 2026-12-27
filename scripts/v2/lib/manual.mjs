// Committed source tables: the manual ones (scripts/sources/manual) and the Russian names (scripts/sources/ru).
// `name` is the file name without ".json"; what each table holds: SOURCES.md in its folder.
import fs from 'node:fs/promises'
import path from 'node:path'
import { MANUAL_DIR, RU_DIR } from './paths.mjs'

export const loadManual = (name) => readJson(path.join(MANUAL_DIR, `${name}.json`))
export const loadRu = (name) => readJson(path.join(RU_DIR, `${name}.json`))

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, 'utf8'))
}
