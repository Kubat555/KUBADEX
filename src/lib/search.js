// Unified search: one normalizer and one ranking for every place that looks a pokemon up
// by what the user typed (header search, pickers, "Who's that Pokemon?" answers).

/**
 * Fold a string into a comparison key: lowercase, no diacritics, no punctuation or spaces.
 * The gender signs (U+2640 -> f, U+2642 -> m) become letters, so the two Nidoran names stay apart, and Russian ё is folded to е.
 * Only [a-z0-9а-я] survive. Russian й is kept: only marks sitting on Latin letters are stripped.
 */
export function normalize(s) {
  return String(s ?? '')
    .toLowerCase()
    .replace(/\u2640/g, 'f')
    .replace(/\u2642/g, 'm')
    .normalize('NFD')
    .replace(/([a-z])[̀-ͯ]+/g, '$1')
    .normalize('NFC') // glues й back together; ё comes back as one char and is folded next
    .replace(/ё/g, 'е')
    .replace(/[^a-z0-9а-я]/g, '')
}

// "#025", "025", "25", "no.25", "No. 25", "№25"
const DEX_NUMBER = /^\s*(?:#|no\.?|№)?\s*(\d{1,4})\s*$/i

/** The dex number a query asks for, or null when the query is not a number. The dexes of Unova start at 0. */
export function parseDexNumber(q) {
  const m = DEX_NUMBER.exec(String(q ?? ''))
  if (!m) return null
  return Number(m[1])
}

/**
 * Damerau–Levenshtein distance (adjacent swaps cost 1) between a and b.
 * Gives up early: any result above `max` is reported as `max + 1`.
 */
export function distance(a, b, max) {
  if (a === b) return 0
  const n = a.length
  const m = b.length
  if (Math.abs(n - m) > max) return max + 1
  if (n === 0 || m === 0) return Math.max(n, m)

  let prev2 = new Array(m + 1) // row i-2 (needed for swaps)
  let prev = Array.from({ length: m + 1 }, (_, j) => j) // row i-1
  let cur = new Array(m + 1) // row i
  let prevMin = 0
  for (let i = 1; i <= n; i++) {
    cur[0] = i
    let curMin = i
    for (let j = 1; j <= m; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1)
      }
      cur[j] = v
      if (v < curMin) curMin = v
    }
    // a swap reaches two rows back, so every later row stays above max only if the last two rows do
    if (curMin > max && prevMin > max) return max + 1
    ;[prev2, prev, cur] = [prev, cur, prev2]
    prevMin = curMin
  }
  return Math.min(prev[m], max + 1)
}

/** Label without the default-form suffix ('Deoxys Normal' -> 'Deoxys'). Temporary until stage 2 data. */
export function speciesLabel(p) {
  return String(p.label ?? '').replace(/\s+Normal$/, '')
}

// Everything a pokemon is found by: `names` of a v2 row (or of any other entry that has them), the fields of a v1 entry.
const namesOf = (p) => p.names ?? [p.name, p.label, speciesLabel(p)]

/** Is the typed WTP guess the pokemon? Exact match after normalize; a guess is not a fuzzy search. */
export function isGuessCorrect(guess, p) {
  const g = normalize(guess)
  return g !== '' && namesOf(p).some((name) => normalize(name) === g)
}

const WORD_SPLIT = /[\s\-.'’:()%]+/
const wordsOf = (text) => String(text ?? '').split(WORD_SPLIT).map(normalize).filter(Boolean)

// Search keys are built once per index array: the index is loaded once and never mutated.
const keyCache = new WeakMap()

function buildKeys(p) {
  const texts = namesOf(p)
  return {
    names: [...new Set(texts.map(normalize))].filter(Boolean),
    words: [...new Set(texts.flatMap(wordsOf))],
  }
}

function getKeys(index) {
  let keys = keyCache.get(index)
  if (!keys) {
    keys = index.map(buildKeys)
    keyCache.set(index, keys)
  }
  return keys
}

// typos allowed in a text of this length
const typoLimit = (length) => (length >= 7 ? 2 : length >= 4 ? 1 : 0)

// Lower is better: 1 exact name, 2 prefix of a name, 3 every typed word starts a word of the names, 4 part of a word,
// 5 typo in the name (distance 1), 6 typo (distance 2), 7 every typed word starts a word or is a typo of one. -1 = no match.
function rankOf({ names, words }, q, typed) {
  if (names.includes(q)) return 1
  if (names.some((k) => k.startsWith(q))) return 2
  if (typed.every((t) => words.some((w) => w.startsWith(t)))) return 3
  if (words.some((w) => w.includes(q))) return 4
  const max = typoLimit(q.length)
  if (max === 0) return -1
  let best = max + 1
  for (const k of names) best = Math.min(best, distance(q, k, max))
  if (best <= max) return 4 + best
  if (typed.length === 1) return -1
  const near = (t, w) => w.startsWith(t) || distance(t, w, typoLimit(t.length)) <= typoLimit(t.length)
  return typed.every((t) => words.some((w) => near(t, w))) ? 7 : -1
}

/**
 * Entries of `index` that match what the user typed, best first: rows of the v2 data, any `{ id, names }`, or v1 entries
 * `{ id, name, label }`.
 * Ranking: dex number > exact name > prefix > words in any order ("alolan raichu") > part of a word > typo; at the same
 * rank those that are `isHere`, then by `orderOf`. `numberOf`: the number that a typed number is compared with.
 * Typos: 1 edit for queries of 4–6 characters, 2 edits for 7+, none for shorter ones.
 * Pass the same array while the user types: a new one costs building the keys again.
 */
export function searchPokemon(index, query, options = {}) {
  const { limit = 8, numberOf = (p) => p.id, isHere = () => true, orderOf = (p) => p.id } = options
  const q = normalize(query)
  if (!q) return []
  const num = parseDexNumber(query)
  const typed = wordsOf(query)
  const keys = getKeys(index)

  const hits = []
  index.forEach((p, i) => {
    const rank = num !== null && numberOf(p) === num ? 0 : rankOf(keys[i], q, typed)
    if (rank >= 0) hits.push({ p, rank, away: isHere(p) ? 0 : 1 })
  })
  hits.sort((a, b) => a.rank - b.rank || a.away - b.away || orderOf(a.p) - orderOf(b.p))
  return hits.slice(0, limit).map((h) => h.p)
}
