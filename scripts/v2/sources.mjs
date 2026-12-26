// Pinned sources of the v2 build: sparse git checkouts by commit, two Showdown files, the system ffmpeg.
// Everything lands in scripts/.cache/v2/src. A build uses the network only here, and only without `offline`.
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import vm from 'node:vm'
import { exists, writeFileAtomic } from './lib/cache.mjs'
import { sha256 } from './lib/hash.mjs'
import { BuildError, log } from './lib/log.mjs'
import { CRIES_DIR, CRIES_REPO, CSV_DIR, POKEAPI_REPO, SPRITES_DIR, SPRITES_REPO, SRC } from './lib/paths.mjs'

const run = promisify(execFile)

// Changing a pin is a task of its own: every count and manual fix was checked against these revisions.
export const PINS = {
  pokeapi: '6b8db7f3cb31cfaa37cb74e5c3edff124bcba5ce',
  sprites: '1dd55c0436d2a5b6e324c0b780e1b1b416fbfb64',
  cries: 'b3a9044bb839b5e3152aaa536c7b463a0fcf0140',
  showdown: '0.11.11',
}

// Sprite folders by `spriteSet` of a cartridge, relative to `spritesDir`. Gen 1–2 come from `transparent/`: the plain
// files have a white background. `black-white` is the root of sprites/pokemon (same images, all 1025 species).
export const SPRITE_SETS = {
  'red-blue': { front: 'versions/generation-i/red-blue/transparent' },
  yellow: { front: 'versions/generation-i/yellow/transparent' },
  gold: withShiny('versions/generation-ii/gold/transparent'),
  silver: withShiny('versions/generation-ii/silver/transparent'),
  crystal: withShiny('versions/generation-ii/crystal/transparent'),
  'ruby-sapphire': withShiny('versions/generation-iii/ruby-sapphire'),
  emerald: withShiny('versions/generation-iii/emerald'),
  'firered-leafgreen': withShiny('versions/generation-iii/firered-leafgreen'),
  'diamond-pearl': withShiny('versions/generation-iv/diamond-pearl'),
  platinum: withShiny('versions/generation-iv/platinum'),
  'heartgold-soulsilver': withShiny('versions/generation-iv/heartgold-soulsilver'),
  'black-white': { front: '.', shiny: 'shiny' },
  'x-y': withShiny('versions/generation-vi/x-y'),
  'omega-ruby-alpha-sapphire': withShiny('versions/generation-vi/omega-ruby-alpha-sapphire'),
  home: withShiny('other/home'),
}

// Official artwork, relative to `spritesDir`.
export const ART_DIR = 'other/official-artwork'

// Every folder with pictures, relative to `spritesDir`.
export const PICTURE_DIRS = [...Object.values(SPRITE_SETS).flatMap((set) => Object.values(set)), ART_DIR]

function withShiny(front) {
  return { front, shiny: `${front}/shiny` }
}

// `dirs`: the folders a checkout must contain; only the files with `ext` directly in them, not in their subfolders.
const REPOS = [
  {
    name: 'pokeapi',
    url: 'https://github.com/PokeAPI/pokeapi.git',
    root: POKEAPI_REPO,
    dirs: [CSV_DIR],
    ext: '.csv',
    exclude: ['!/data/v2/csv/conquest_*'],
  },
  {
    name: 'sprites',
    url: 'https://github.com/PokeAPI/sprites.git',
    root: SPRITES_REPO,
    dirs: PICTURE_DIRS.map((dir) => path.join(SPRITES_DIR, dir)),
    ext: '.png',
  },
  {
    name: 'cries',
    url: 'https://github.com/PokeAPI/cries.git',
    root: CRIES_REPO,
    dirs: [path.join(CRIES_DIR, 'latest'), path.join(CRIES_DIR, 'legacy')],
    ext: '.ogg',
  },
]

// Learnsets and tiers of Legends: Z-A and Mega Dimension (PokéAPI has none).
const SHOWDOWN_FILES = {
  learnsets: {
    file: 'learnsets.js',
    exportName: 'Learnsets',
    sha256: '3dd675f5797d4e52b4c2f887dbef1a899e388c9f395b38bb2c3a14bc5ffe19c1',
  },
  formatsData: {
    file: 'formats-data.js',
    exportName: 'FormatsData',
    sha256: '284a7e3598fc6132fd042960eead4bf821854798ed3a882a4e0566dcd59c099d',
  },
}
const SHOWDOWN_URL = `https://cdn.jsdelivr.net/npm/pokemon-showdown@${PINS.showdown}/dist/data/mods/gen9legends/`
const SHOWDOWN_DIR = path.join(SRC, `showdown-${PINS.showdown}`)

/**
 * Makes sure every source is in the cache at its pin and returns where it is. Without `offline` it downloads what is
 * missing or damaged; with `offline` it only checks, and fails with the full list of gaps.
 *
 * `built` is the commit date (YYYY-MM-DD) of the PokéAPI pin; `showdown` holds the parsed tables; `ffmpeg` is the
 * command to run.
 */
export async function ensure({ offline = false } = {}) {
  const ffmpeg = await findFfmpeg() // first: a missing tool should fail before a long download

  const items = [
    ...REPOS.map((repo) => ({ name: repo.name, problem: () => repoProblem(repo), fetch: () => fetchRepo(repo) })),
    ...Object.values(SHOWDOWN_FILES).map((entry) => ({
      name: `showdown ${entry.file}`,
      problem: () => showdownProblem(entry),
      fetch: () => fetchShowdown(entry),
    })),
  ]
  const gaps = []
  for (const item of items) {
    let problem = await item.problem()
    if (problem && !offline) {
      log(`  ${item.name}: ${problem}, downloading`)
      await item.fetch()
      problem = await item.problem()
    }
    if (problem) gaps.push(`  - ${item.name}: ${problem}`)
  }
  if (gaps.length) {
    const fix = offline ? '\nFill it with network access: npm run data:v2 -- --only=sources' : ''
    throw new BuildError(`The source cache is not complete (${SRC}):\n${gaps.join('\n')}${fix}`)
  }

  const [learnsets, formatsData] = await Promise.all(Object.values(SHOWDOWN_FILES).map(readShowdown))
  return {
    csvDir: CSV_DIR,
    spritesDir: SPRITES_DIR,
    criesDir: CRIES_DIR,
    showdown: { learnsets, formatsData },
    ffmpeg,
    built: await git(REPOS[0], ['show', '-s', '--format=%cs', 'HEAD']),
  }
}

// --- git ---

const masks = (repo) => [
  ...repo.dirs.map((dir) => `/${path.relative(repo.root, dir)}/*${repo.ext}`),
  ...(repo.exclude ?? []),
]

/** What is wrong with a checkout, or null. Reads only local files: never asks the remote for a missing object. */
async function repoProblem(repo) {
  if (!(await exists(path.join(repo.root, '.git', 'HEAD')))) return 'not in the cache'
  let head
  try {
    head = await git(repo, ['rev-parse', '--verify', '--quiet', 'HEAD'])
  } catch {
    return 'download was interrupted'
  }
  const pin = PINS[repo.name]
  if (head !== pin) return `at ${head.slice(0, 8)}, pinned ${pin.slice(0, 8)}`
  if ((await git(repo, ['sparse-checkout', 'list'])) !== masks(repo).join('\n')) return 'checked out with other masks'
  const changed = await git(repo, ['status', '--porcelain', '--untracked-files=no', '--no-renames'])
  if (changed) return `${changed.split('\n').length} files missing or changed`
  for (const dir of repo.dirs) {
    if (!(await countFiles(dir, repo.ext))) return `no ${repo.ext} files in ${path.relative(repo.root, dir)}`
  }
  return null
}

/** Downloads one commit without history and only the files under the masks; also repairs a damaged checkout. */
async function fetchRepo(repo) {
  await fs.mkdir(repo.root, { recursive: true })
  await gitOnline(repo, ['init', '--quiet']) // does nothing to an existing repository
  if (!(await git(repo, ['remote']))) await gitOnline(repo, ['remote', 'add', 'origin', repo.url])
  await gitOnline(repo, ['sparse-checkout', 'set', '--no-cone', ...masks(repo)])
  await gitOnline(repo, ['fetch', '--depth', '1', '--filter=blob:none', 'origin', PINS[repo.name]])
  await gitOnline(repo, ['checkout', '--force', 'FETCH_HEAD'])
}

// GIT_DIR is always explicit: if a cached .git were damaged, plain git would walk up and act on this project's own repo.
const gitEnv = (repo) => ({ ...process.env, GIT_DIR: path.join(repo.root, '.git'), GIT_WORK_TREE: repo.root })
const gitArgs = (args) => ['-c', 'core.autocrlf=false', '-c', 'advice.detachedHead=false', ...args]

/** Local query; returns trimmed stdout. Takes no locks, so parallel builds can share one cache. */
async function git(repo, args) {
  const env = { ...gitEnv(repo), GIT_NO_LAZY_FETCH: '1', GIT_OPTIONAL_LOCKS: '0' }
  const { stdout } = await run('git', gitArgs(args), { cwd: repo.root, env, maxBuffer: 1 << 26 })
  return stdout.trimEnd()
}

/** Step of a download: git's own progress and errors go straight to the terminal. */
function gitOnline(repo, args) {
  return new Promise((resolve, reject) => {
    const child = spawn('git', gitArgs(args), { cwd: repo.root, env: gitEnv(repo), stdio: ['ignore', 'inherit', 'inherit'] })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new BuildError(`${repo.name}: git ${args[0]} failed (exit ${code}). Run again, or delete ${repo.root} to start over.`))
    })
  })
}

// --- Showdown ---

async function showdownProblem({ file, sha256: expected }) {
  const cached = path.join(SHOWDOWN_DIR, file)
  if (!(await exists(cached))) return 'not in the cache'
  return sha256(await fs.readFile(cached)) === expected ? null : 'content differs from the pinned sha256'
}

async function fetchShowdown({ file, sha256: expected }) {
  const res = await fetch(SHOWDOWN_URL + file)
  if (!res.ok) throw new BuildError(`HTTP ${res.status} for ${SHOWDOWN_URL}${file}`)
  const body = Buffer.from(await res.arrayBuffer())
  const actual = sha256(body)
  if (actual !== expected) throw new BuildError(`${SHOWDOWN_URL}${file}: sha256 ${actual}, pinned ${expected}`)
  await writeFileAtomic(path.join(SHOWDOWN_DIR, file), body)
}

/** The files are CommonJS bundles that only define one object: run in an empty context, take it as plain data. */
async function readShowdown({ file, exportName }) {
  const code = await fs.readFile(path.join(SHOWDOWN_DIR, file), 'utf8')
  const module = { exports: {} }
  vm.runInNewContext(code, { module, exports: module.exports }, { filename: file })
  return JSON.parse(JSON.stringify(module.exports[exportName]))
}

// --- ffmpeg ---

async function findFfmpeg() {
  const command = 'ffmpeg'
  const hint = 'Install it with: brew install ffmpeg'
  let encoders
  try {
    encoders = (await run(command, ['-hide_banner', '-encoders'])).stdout
  } catch (err) {
    throw new BuildError(err.code === 'ENOENT' ? `ffmpeg is not installed. ${hint}` : `ffmpeg does not run: ${err.message}\n${hint}`)
  }
  if (!/\blibmp3lame\b/.test(encoders)) throw new BuildError(`ffmpeg is built without libmp3lame (needed for the cries). ${hint}`)
  return command
}

// --- summary ---

async function countFiles(dir, ext) {
  if (!(await exists(dir))) return 0
  return (await fs.readdir(dir)).filter((name) => name.endsWith(ext)).length
}

/** Files checked out per repository, for the log of the `sources` phase. */
export async function countSourceFiles() {
  const counts = {}
  for (const repo of REPOS) {
    counts[repo.name] = 0
    for (const dir of repo.dirs) counts[repo.name] += await countFiles(dir, repo.ext)
  }
  return counts
}
