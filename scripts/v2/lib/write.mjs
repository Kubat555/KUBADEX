// Output trees: canonical JSON and whole-tree replacement that survives a kill at any point.
import fs from 'node:fs/promises'
import path from 'node:path'
import { exists } from './cache.mjs'

/**
 * Replaces the whole tree `dir` with `files` (relative path → Buffer, string or JSON value).
 *
 * Writes `<dir>.tmp-<pid>`, then renames dir → `<dir>.old-<pid>` and tmp → dir, then deletes old. So `dir` is
 * always one complete tree, old or new; the only gap is between the two renames, and recoverTree closes it on
 * the next start by putting old back.
 */
export async function writeTree(dir, files) {
  if (!files.size) throw new Error(`writeTree: no files for ${dir}`)
  await recoverTree(dir)
  const tmp = `${dir}.tmp-${process.pid}`
  const old = `${dir}.old-${process.pid}`
  try {
    for (const [rel, data] of files) {
      if (path.isAbsolute(rel) || path.normalize(rel) !== rel || rel.startsWith('..')) {
        throw new Error(`writeTree: bad path "${rel}"`)
      }
      const file = path.join(tmp, rel)
      await fs.mkdir(path.dirname(file), { recursive: true })
      // wx: two names that differ only in case are one file on macOS; fail instead of losing one of them.
      await fs.writeFile(file, toBytes(rel, data), { flag: 'wx' })
    }
    if (await exists(dir)) await fs.rename(dir, old)
    await fs.rename(tmp, dir)
  } catch (err) {
    await recoverTree(dir)
    throw err
  }
  await fs.rm(old, { recursive: true, force: true })
}

/** Cleans up after an interrupted writeTree: puts the old tree back if `dir` is gone, deletes the leftovers. */
export async function recoverTree(dir) {
  const parent = path.dirname(dir)
  const base = path.basename(dir)
  if (!(await exists(parent))) return
  const names = await fs.readdir(parent)
  let old = names.filter((n) => n.startsWith(`${base}.old-`))
  if (!names.includes(base) && old.length) {
    await fs.rename(path.join(parent, old[0]), dir)
    old = old.slice(1)
  }
  const tmp = names.filter((n) => n.startsWith(`${base}.tmp-`))
  for (const name of [...tmp, ...old]) await fs.rm(path.join(parent, name), { recursive: true, force: true })
}

function toBytes(rel, data) {
  if (typeof data === 'string' || data instanceof Uint8Array) return data
  return canonicalJson(data, rel)
}

/**
 * Compact JSON by the v2 format rules, so that equal data always gives equal bytes: object keys sorted, keys
 * without a value (null, undefined) left out; arrays keep their order, a missing value inside is null, trailing
 * nulls are dropped.
 */
export function canonicalJson(value, name = 'value') {
  return JSON.stringify(canonical(value, name))
}

function canonical(value, at) {
  if (value == null) return null
  if (typeof value === 'string' || typeof value === 'boolean') return value
  if (Number.isFinite(value)) return value
  if (Array.isArray(value)) {
    const out = Array.from(value, (v, i) => canonical(v, `${at}[${i}]`))
    while (out.length && out.at(-1) === null) out.pop()
    return out
  }
  // Rejects NaN, Map, Set, Date, functions: JSON.stringify would silently turn them into null, {} or nothing.
  if (Object.prototype.toString.call(value) !== '[object Object]') {
    throw new TypeError(`${at}: ${String(value)} has no JSON form`)
  }
  const out = {}
  for (const key of Object.keys(value).sort()) {
    if (value[key] != null) out[key] = canonical(value[key], `${at}.${key}`)
  }
  return out
}
