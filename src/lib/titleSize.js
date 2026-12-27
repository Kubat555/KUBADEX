// How wide a title in the display font is, so that it can be as large as its place allows without measuring anything in the
// browser: `<h1 class="title-fit" style="--max: 13.25rem; --em: {lineEm(name)}">` in an `@container` (styles/main.css).

// The advance widths of Sofia Sans Extra Condensed 900 in em. The letters are capitals: `font-display` makes them so.
const WIDTHS = {
  A: 0.463, B: 0.44, C: 0.468, D: 0.469, E: 0.395, É: 0.395, F: 0.389, G: 0.473, H: 0.48, I: 0.216, J: 0.216, K: 0.462, L: 0.361,
  M: 0.582, N: 0.481, O: 0.472, P: 0.421, Q: 0.472, R: 0.452, S: 0.408, T: 0.404, U: 0.472, V: 0.464, W: 0.645, X: 0.446, Y: 0.446,
  Z: 0.404, ' ': 0.126, '\u00a0': 0.126, '’': 0.269, "'": 0.187, ',': 0.269, '!': 0.242, '?': 0.381, '-': 0.343, '.': 0.247, ':': 0.237,
  '(': 0.218, ')': 0.218, '&': 0.473, '/': 0.331, '%': 0.677, '#': 0.444, '×': 0.42,
  '♀': 1, '♂': 1, // Sofia does not have them: the system draws them, 1em wide at most
}
for (const digit of '0123456789') WIDTHS[digit] = 0.455 // that of the 4, the widest one
const OTHER = 0.6 // of a character that is not here
const KERNING = 1.02 // pairs of letters make a word up to 1.4% wider than the sum

/** The width of `text` on one line, in em of its font size. */
export function lineEm(text) {
  let sum = 0
  for (const char of text.toUpperCase()) sum += WIDTHS[char] ?? OTHER
  return sum * KERNING
}

/** The same for its widest word: for a title that may break into lines, but not inside a word. */
export const wordEm = (text) => Math.max(...text.split(' ').map(lineEm))
