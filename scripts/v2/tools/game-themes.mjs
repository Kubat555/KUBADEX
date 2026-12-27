// The colours of the 38 games and National → src/styles/games.css, from `color` in scripts/sources/manual/cartridges.json.
// Run it again after changing a colour there or the rule below:
//
//   node scripts/v2/tools/game-themes.mjs
//
// A game has seven colours, all of its own hue; only their lightness and strength differ:
//   ground  the page                          field   the band of a page, what is chosen; only white text on it
//   panel   panels, controls on the ground    stripe  the other stripe of the band
//   line    quiet lines, empty tracks,        bar     a filled bar
//           controls on a panel               soft    quiet text on ground, panel and line
// The file is written only if every pair of colours that meets on a page has its contrast (WCAG 2.x).
import path from 'node:path'
import { writeFileAtomic } from '../lib/cache.mjs'
import { BuildError, log } from '../lib/log.mjs'
import { loadManual } from '../lib/manual.mjs'
import { ROOT } from '../lib/paths.mjs'

const FILE = path.join(ROOT, 'src', 'styles', 'games.css')

// National has no cartridge: it has the red of the Poké Ball. LeafGreen's colour in the table is almost that of Emerald, and
// the two stand side by side in the switch of the five Gen 3 games: here it has the green of its box.
const LOOK = { national: '#e5391f', leafgreen: '#5f9e1f' }

const WHITE = '#ffffff'
// the colours of src/styles/main.css that are the same in every game
const ACCENT = '#ffd23e'
const BAD = '#ff9a7a'
const GOOD = '#8fd0ff'

const ROLES = ['ground', 'panel', 'line', 'field', 'stripe', 'bar', 'soft']
const TEXT = 4.5 // the least contrast of a text
const LARGE = 3 // and of a text from 24px, a frame or a bar
const PAIRS = [
  [WHITE, 'field', TEXT],
  [WHITE, 'stripe', TEXT],
  [WHITE, 'line', TEXT],
  ['soft', 'ground', TEXT],
  ['soft', 'panel', TEXT],
  ['soft', 'line', TEXT],
  [ACCENT, 'field', LARGE],
  [ACCENT, 'stripe', LARGE],
  [ACCENT, 'ground', TEXT],
  [ACCENT, 'panel', TEXT],
  [ACCENT, 'line', TEXT],
  ['bar', 'line', LARGE],
  [BAD, 'ground', TEXT],
  [BAD, 'panel', TEXT],
  [GOOD, 'ground', TEXT],
  [GOOD, 'panel', TEXT],
]
const NAMES = { [WHITE]: 'white', [ACCENT]: 'accent', [BAD]: 'bad', [GOOD]: 'good' }

async function main() {
  const games = [{ slug: 'national' }, ...(await loadManual('cartridges'))]
  const themes = games.map(({ slug, color }) => ({ slug, ...themeOf(LOOK[slug] ?? color.toLowerCase()) }))
  const lowest = check(themes)
  await writeFileAtomic(FILE, toCss(themes))
  log(`  games.css: ${themes.length} themes`)
  for (const { name, value, slug } of lowest) log(`  ${name}: at least ${value.toFixed(2)} (${slug})`)
}

const DEGREE = Math.PI / 180

function themeOf(color) {
  let [lightness, chroma, hue] = toLch(color)
  let limit = 5.2 // the contrast of white on `field`
  // A yellow dark enough for white text is a swamp green: these hues move to amber, which stays brighter.
  const degrees = hue / DEGREE
  if (chroma > 0.05 && degrees > 75 && degrees < 115) {
    hue = (75 - (degrees - 75) * 0.4) * DEGREE
    limit = 4.6
  }
  lightness = Math.min(lightness, 0.62)
  while (contrast(WHITE, fromLch(lightness, chroma, hue)) < limit) lightness -= 0.002
  lightness = Math.max(lightness, 0.36) // Black: a darker band would be lost on its ground

  const field = fromLch(lightness, chroma, hue)
  const strong = toLch(field)[1] // the chroma that sRGB has left
  const quiet = Math.min(strong, 0.13) // the dark colours of a red game would look like blood
  return {
    ground: fromLch(0.182, quiet * 0.23, hue),
    panel: fromLch(0.262, quiet * 0.37, hue),
    line: fromLch(0.374, quiet * 0.54, hue),
    field,
    stripe: fromLch(lightness - 0.028, strong * 0.94, hue),
    bar: fromLch(0.74, quiet * 0.9, hue),
    soft: fromLch(0.81, quiet * 0.36, hue),
  }
}

/** Throws if a pair of colours is under its limit; returns the lowest contrast of each pair. */
function check(themes) {
  const problems = []
  const lowest = PAIRS.map(([over, under, limit]) => {
    const name = `${NAMES[over] ?? over} on ${under}`
    const values = themes.map((theme) => ({ name, slug: theme.slug, value: contrast(theme[over] ?? over, theme[under]) }))
    // Not `value < limit`: a colour that is not #rrggbb gives NaN.
    for (const { slug, value } of values.filter(({ value }) => !(value >= limit))) {
      problems.push(`${slug}: ${name} has ${value.toFixed(2)}, less than ${limit}`)
    }
    return values.reduce((a, b) => (b.value < a.value ? b : a))
  })
  if (problems.length) throw new BuildError(`games.css is not written:\n  - ${problems.join('\n  - ')}`)
  return lowest
}

function toCss(themes) {
  const rule = (theme) => {
    // National is also the look without a game. The order counts: `:root` and `[data-game]` have the same specificity.
    const selector = `${theme.slug === 'national' ? ':root, ' : ''}[data-game="${theme.slug}"]`
    return `${selector} { ${ROLES.map((role) => `--${role}: ${theme[role]};`).join(' ')} }`
  }
  return `/* Generated by scripts/v2/tools/game-themes.mjs, do not edit. A game colours the element with its data-game and all in it. */
${themes.map(rule).join('\n')}
`
}

// --- colour maths; a colour is always the text #rrggbb ---

function contrast(a, b) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

function luminance(color) {
  const [r, g, b] = toRgb(color).map(toLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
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
