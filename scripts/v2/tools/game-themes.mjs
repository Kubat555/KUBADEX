// The colours of the 38 games and National → src/styles/games.css, from `color` in scripts/sources/manual/cartridges.json
// and the surfaces in src/styles/main.css. Run it again after changing one of them:
//
//   node scripts/v2/tools/game-themes.mjs
//
// `--game` is for lines, borders and fills, `--game-ink` for text on the site's surfaces, `--game-on` for text on a `--game`
// fill. A source colour that cannot be read there gets another lightness: the hue stays, and the chroma drops only as far as
// sRGB requires. The file is written only if every value keeps its contrast (WCAG 2.x).
import fs from 'node:fs/promises'
import path from 'node:path'
import { writeFileAtomic } from '../lib/cache.mjs'
import { BuildError, log } from '../lib/log.mjs'
import { loadManual } from '../lib/manual.mjs'
import { ROOT } from '../lib/paths.mjs'

const STYLES = path.join(ROOT, 'src', 'styles')
const WHITE = '#ffffff'
const LINE = 3 // the least contrast of a line or a fill, and of a text
const TEXT = 4.5
const MARGIN = 0.05 // a colour that has to move goes this much further
const STEP = 0.002 // of the OKLCH lightness, 0–1
const TINT = 0.06 // the most that leaves `dim` text readable in every game
const INK_TINT = 0.12 // `--game-ink` is chosen on a tint twice as strong, so that it can also stand on a deeper fill
const CHIP = 0.24 // the fill of a selected ui/Chip.vue

async function main() {
  const tokens = await readTokens()
  // National has no cartridge: it keeps the accent of the site itself.
  const games = [{ slug: 'national', color: tokens.dexglow }, ...(await loadManual('cartridges'))]
  const themes = games.map(({ slug, color }) => ({ slug, ...themeOf(color.toLowerCase(), tokens) }))
  // Black's accent is grey, because black cannot be seen on this site; its cartridge stays black.
  const black = themes.find(({ slug }) => slug === 'black')
  black.shell = black.source

  const lowest = check(themes, tokens)
  await writeFileAtomic(path.join(STYLES, 'games.css'), toCss(themes))
  log(`  games.css: ${themes.length} themes, ${themes.filter(({ source, game }) => game !== source).length} colours moved`)
  for (const { name, value, slug } of lowest) log(`  ${name}: at least ${value.toFixed(2)} (${slug})`)
}

/** The colours of main.css that the themes are measured against. */
async function readTokens() {
  const css = await fs.readFile(path.join(STYLES, 'main.css'), 'utf8')
  const names = ['bg', 'surface-1', 'panel', 'surface-2', 'ink', 'dim', 'dexglow']
  return Object.fromEntries(
    names.map((name) => {
      const color = css.match(new RegExp(`--color-${name}: (#[0-9a-f]{6});`))?.[1]
      if (!color) throw new BuildError(`main.css has no --color-${name} of the form #rrggbb`)
      return [name, color]
    }),
  )
}

function themeOf(source, tokens) {
  let game = move(source, STEP, (color) => onSurfaces(color, tokens) >= LINE + MARGIN)
  let on = [WHITE, tokens.bg].find((color) => contrast(color, game) >= TEXT)
  if (!on) {
    // Too dark for the one and too light for the other: darker until white can be read. It stays visible as a line, because
    // white needs a luminance under 0.183 and the lightest surface one above 0.146.
    on = WHITE
    game = move(game, -STEP, (color) => contrast(on, color) >= TEXT + MARGIN)
  }
  const tint = (share) => mix(game, share, tokens['surface-1'])
  const lowest = (color) => Math.min(onSurfaces(color, tokens), contrast(color, tint(INK_TINT)))
  const ink = move(game, STEP, (color) => lowest(color) >= TEXT + MARGIN)
  return { source, game, ink, on, tint: tint(TINT), shell: game }
}

/** The first colour that passes, starting with the given one and changing its lightness by `step`. */
function move(color, step, passes) {
  let [lightness, chroma, hue] = toLch(color)
  while (!passes(color) && (step > 0 ? lightness < 1 : lightness > 0)) {
    lightness += step
    color = fromLch(lightness, chroma, hue)
  }
  return color
}

/** Throws if a pair of colours is under its limit; returns the lowest contrast of each kind. */
function check(themes, tokens) {
  const kinds = [
    ['--game on the surfaces', LINE, ({ game }) => onSurfaces(game, tokens)],
    ['--game-on on --game', TEXT, ({ on, game }) => contrast(on, game)],
    ['--game-on on --game-shell', TEXT, ({ on, shell }) => contrast(on, shell)],
    ['--game-ink on the surfaces', TEXT, ({ ink }) => onSurfaces(ink, tokens)],
    ['--game-ink on --game-tint', TEXT, ({ ink, tint }) => contrast(ink, tint)],
    ['dim text on --game-tint', TEXT, ({ tint }) => contrast(tokens.dim, tint)],
    ['ink text on a chip', TEXT, ({ game }) => contrast(tokens.ink, mix(game, CHIP, tokens['surface-1']))],
  ]
  const problems = []
  const lowest = kinds.map(([name, limit, measure]) => {
    const values = themes.map((theme) => ({ name, slug: theme.slug, value: measure(theme) }))
    // Not `value < limit`: a colour that is not #rrggbb gives NaN.
    for (const { slug, value } of values.filter(({ value }) => !(value >= limit))) {
      problems.push(`${slug}: ${name} has ${value.toFixed(2)}, less than ${limit}`)
    }
    return values.reduce((a, b) => (b.value < a.value ? b : a))
  })
  if (problems.length) throw new BuildError(`games.css is not written:\n  - ${problems.join('\n  - ')}`)
  return lowest
}

function toCss([national, ...games]) {
  const values = ({ game, ink, on, shell }) =>
    `--game: ${game}; --game-ink: ${ink}; --game-on: ${on};${shell === game ? '' : ` --game-shell: ${shell};`}`
  // The order counts: all these selectors have the same specificity. The derived colours are declared on the element with
  // `data-game` itself (on :root alone they would keep the colours of the page's game), then the default, then each game.
  return `/* Generated by scripts/v2/tools/game-themes.mjs, do not edit. A game colours the element with its data-game and all in it. */
:root, [data-game] { --game-shell: var(--game); --game-tint: color-mix(in srgb, var(--game) ${TINT * 100}%, var(--color-surface-1)); }
:root, [data-game="national"] { ${values(national)} }
${games.map((theme) => `[data-game="${theme.slug}"] { ${values(theme)} }`).join('\n')}
`
}

// --- colour maths; a colour is always the text #rrggbb ---

/** The contrast on the surface where it is lowest. */
function onSurfaces(color, tokens) {
  return Math.min(...['bg', 'surface-1', 'panel', 'surface-2'].map((name) => contrast(color, tokens[name])))
}

function contrast(a, b) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

function luminance(color) {
  const [r, g, b] = toRgb(color).map(toLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** `color-mix(in srgb, color share, base)` */
function mix(color, share, base) {
  const under = toRgb(base)
  return fromRgb(toRgb(color).map((value, i) => value * share + under[i] * (1 - share)))
}

const toRgb = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
const fromRgb = (rgb) => `#${rgb.map((v) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('')}`
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const fromLinear = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
const clamp = (v) => Math.min(1, Math.max(0, v))

// OKLCH and its matrices: https://bottosson.github.io/posts/oklab/
function toLch(color) {
  const [r, g, b] = toRgb(color).map(toLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)]
}

/** With less chroma if the colour does not exist in sRGB. */
function fromLch(lightness, chroma, hue) {
  const linear = (c) => lchToLinearRgb(lightness, c, hue)
  const exists = (c) => linear(c).every((v) => v >= -0.0001 && v <= 1.0001)
  let [low, high] = exists(chroma) ? [chroma, chroma] : [0, chroma]
  while (high - low > 1e-7) {
    const middle = (low + high) / 2
    if (exists(middle)) low = middle
    else high = middle
  }
  return fromRgb(linear(low).map((v) => fromLinear(clamp(v))))
}

function lchToLinearRgb(lightness, chroma, hue) {
  const A = chroma * Math.cos(hue)
  const B = chroma * Math.sin(hue)
  const l = (lightness + 0.3963377774 * A + 0.2158037573 * B) ** 3
  const m = (lightness - 0.1055613458 * A - 0.0638541728 * B) ** 3
  const s = (lightness - 0.0894841775 * A - 1.291485548 * B) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

main().catch((err) => {
  console.error(err instanceof BuildError ? `\n${err.message}` : err)
  process.exitCode = 1
})
