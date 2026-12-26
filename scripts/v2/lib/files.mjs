// Reading of folders, for the checks of the finished output.
import fs from 'node:fs/promises'
import path from 'node:path'
import { exists } from './cache.mjs'

/** All files below a folder, sorted: `[{ file, size }]`, `file` relative to it. Empty if there is no such folder. */
export async function listFiles(dir) {
  if (!(await exists(dir))) return []
  const entries = await fs.readdir(dir, { recursive: true, withFileTypes: true })
  // Finder puts a .DS_Store into the folders it shows. It is not in git, so it is no part of the output.
  const files = entries
    .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
    .map((entry) => path.join(entry.parentPath, entry.name))
  return Promise.all(
    files.sort().map(async (file) => ({ file: path.relative(dir, file), size: (await fs.stat(file)).size })),
  )
}
