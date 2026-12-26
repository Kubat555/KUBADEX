// Small helpers for files in the build cache (scripts/.cache/v2).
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

/** Writes a cache file so that a killed process never leaves a half-written one: tmp file, then rename. */
export async function writeFileAtomic(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.tmp-${process.pid}`
  try {
    await fs.writeFile(tmp, data)
    await fs.rename(tmp, file)
  } catch (err) {
    await fs.rm(tmp, { force: true })
    throw err
  }
}
