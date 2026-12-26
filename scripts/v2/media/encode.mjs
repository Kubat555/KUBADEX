// Shared by all media encoders: sharp set up for repeatable output, the encoding cache, parallel work.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { exists, writeFileAtomic } from '../lib/cache.mjs'
import { sha256 } from '../lib/hash.mjs'
import { ENC } from '../lib/paths.mjs'

// One thread per image: the AVIF encoder splits a picture by the number of threads, and that number defaults to the
// CPU cores, so the same source would give other (and ~5% larger) bytes on another machine. mapParallel uses the cores.
sharp.concurrency(1)

export { sharp }

/**
 * Bytes of `encode()`, from the encoding cache if this `source` (Buffer) was already encoded with these `params`.
 * `params` (JSON value) must name everything else that changes the result, the version of the encoder included.
 */
export async function cachedEncode(source, params, encode) {
  const key = sha256(Buffer.concat([source, Buffer.from(JSON.stringify(params))]))
  const file = path.join(ENC, key)
  if (await exists(file)) return { data: await fs.readFile(file), cached: true }
  const data = await encode()
  await writeFileAtomic(file, data)
  return { data, cached: false }
}

/** Runs async `fn` over an array, as many items at once as there are CPU cores; the results keep the order. */
export async function mapParallel(items, fn) {
  const results = new Array(items.length)
  // One generator shared by all workers: when fn throws, for…of closes it, so the other workers stop too.
  const queue = (function* () {
    yield* items.entries()
  })()
  const work = async () => {
    for (const [i, item] of queue) results[i] = await fn(item)
  }
  await Promise.all(Array.from({ length: os.availableParallelism() }, work))
  return results
}
