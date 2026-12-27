// Wikitext of Bulbapedia pages (CC BY-NC-SA 2.5), for the one-off network tools; no build phase uses it.
import fs from 'node:fs/promises'
import path from 'node:path'
import { exists, writeFileAtomic } from './cache.mjs'
import { BuildError, log } from './log.mjs'
import { CACHE } from './paths.mjs'

const API = 'https://bulbapedia.bulbagarden.net/w/api.php'
const USER_AGENT = 'KUBADEX build (non-commercial fan site)'

/**
 * Wikitext of one pinned revision of a page. A revision never changes, so it is downloaded once and then read from the
 * cache. Call it for one page at a time: the site asks bots not to send requests in parallel.
 */
export async function loadWikitext({ title, revid }) {
  const file = path.join(CACHE, 'bulbapedia', `${revid}.wiki`)
  log(`  ${title}, revid ${revid}`)
  if (await exists(file)) return fs.readFile(file, 'utf8')

  const query = { action: 'parse', oldid: revid, prop: 'wikitext|revid', format: 'json', formatversion: '2' }
  const res = await fetch(`${API}?${new URLSearchParams(query)}`, { headers: { 'User-Agent': USER_AGENT } })
  if (!res.ok) throw new BuildError(`HTTP ${res.status} for ${title}, revid ${revid}`)
  const { parse, error } = await res.json()
  if (error) throw new BuildError(`${title}, revid ${revid}: ${error.info}`)
  if (parse.title !== title || parse.revid !== revid) {
    throw new BuildError(`Revid ${revid} is "${parse.title}" @ ${parse.revid}, expected "${title}"`)
  }
  await writeFileAtomic(file, parse.wikitext)
  return parse.wikitext
}
