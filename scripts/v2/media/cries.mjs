// Cries, one MP3 per pokemon id: cries/latest/<id>.mp3 for every pokemon, cries/legacy/<id>.mp3 for Gen 1–5.
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { loadCsv } from '../csv.mjs'
import { log } from '../lib/log.mjs'
import { cachedEncode, mapParallel } from './encode.mjs'

const run = promisify(execFile)

const ONLY_SOUND = ['-map', '0:a:0', '-vn', '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '0']

// Output folder = source folder → arguments of ffmpeg. Most legacy sources have a sample rate of 10.5 kHz.
const FOLDERS = {
  latest: [...ONLY_SOUND, '-c:a', 'libmp3lame', '-ac', '1', '-b:a', '32k', '-ar', '22050'],
  legacy: [...ONLY_SOUND, '-c:a', 'libmp3lame', '-ac', '1', '-b:a', '16k', '-ar', '11025'],
}

/** Returns `files` (path in the media tree → Buffer) and `missing` ({latest, legacy}: pokemon ids without a cry). */
export async function buildCries({ criesDir, ffmpeg }) {
  const ids = (await loadCsv('pokemon')).rows.map(({ id }) => id)
  const expected = new Set(ids.map((id) => `${id}.ogg`))
  const encoder = (await run(ffmpeg, ['-version'])).stdout
  const files = new Map()
  const missing = {}
  for (const [folder, args] of Object.entries(FOLDERS)) {
    const dir = path.join(criesDir, folder)
    const names = new Set((await fs.readdir(dir)).filter((name) => name.endsWith('.ogg')).sort())
    const found = ids.filter((id) => names.has(`${id}.ogg`))
    const ignored = [...names].filter((name) => !expected.has(name))
    const cries = await mapParallel(found, async (id) => {
      const file = path.join(dir, `${id}.ogg`)
      const source = await fs.readFile(file)
      return { id, ...(await cachedEncode(source, { args, encoder }, () => encodeMp3(ffmpeg, file, args))) }
    })
    for (const { id, data } of cries) files.set(`cries/${folder}/${id}.mp3`, data)
    missing[folder] = ids.filter((id) => !names.has(`${id}.ogg`))

    const megabytes = cries.reduce((sum, { data }) => sum + data.length, 0) / 1e6
    log(`  cries ${folder}: ${cries.length} files, ${megabytes.toFixed(1)} MB, encoded ${cries.filter((c) => !c.cached).length}`)
    log(`  cries ${folder}: no cry for ${missing[folder].length} pokemon; ignored files: ${ignored.join(', ') || 'none'}`)
  }
  return { files, missing }
}

/**
 * The sound of one file as MP3 without tags. All sources are called .ogg, but 92 are MP3 (8 of them with a large cover
 * picture) and 24 are WAV: ffmpeg finds the format by the content.
 */
async function encodeMp3(ffmpeg, file, args) {
  const { stdout, stderr } = await run(ffmpeg, ['-nostdin', '-v', 'error', '-i', file, ...args, '-f', 'mp3', 'pipe:1'], {
    encoding: 'buffer',
    maxBuffer: 1 << 26,
  })
  // With a damaged source ffmpeg can print an error, write what it could read and still exit with 0.
  if (stderr.length || !stdout.length) throw new Error(`${file}: ${stderr.toString() || 'ffmpeg wrote nothing'}`)
  return stdout
}
