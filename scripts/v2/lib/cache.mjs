// Small helpers for files in the build cache (scripts/.cache/v2).
import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

export async function exists(p) {
  try {
    await fs.access(p)
    return true
  } catch {
    return false
  }
}

/**
 * Writes a cache file so that a killed process never leaves a half-written one: tmp file, then rename. Two writers of
 * the same file do not disturb each other, also within one process: every call has its own tmp file.
 */
export async function writeFileAtomic(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${randomUUID()}`
  try {
    await fs.writeFile(tmp, data)
    await fs.rename(tmp, file)
  } catch (err) {
    await fs.rm(tmp, { force: true })
    throw err
  }
}
