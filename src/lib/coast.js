// The coast of a region: the outline of the land under the places of its map.

/**
 * An SVG path around all `#` of `land` (one string for each row of the grid of the map), islands and lakes too.
 *
 * @param {string[]} land
 * @param {object} p
 * @param {number} p.cw     width and
 * @param {number} p.ch     height of a cell in px
 * @param {number} p.ox     where the grid begins, from the left and
 * @param {number} p.oy     from the top
 * @param {number} p.grow   so many px the land is larger than its cells, on every side
 * @param {number} p.round  radius of its corners
 */
export function coast(land, { cw, ch, ox, oy, grow, round }) {
  return outlines(land).map((corners) => {
    const points = corners.map(({ at: [x, y], dir: after }, i) => {
      const before = corners.at(i - 1).dir
      return {
        before,
        after,
        x: ox + x * cw + grow * (before[1] + after[1]),
        y: oy + y * ch - grow * (before[0] + after[0]),
      }
    })
    const line = points.map(({ before, after, x, y }, i) => {
      const from = `${px(x - before[0] * round)} ${px(y - before[1] * round)}`
      const to = `${px(x + after[0] * round)} ${px(y + after[1] * round)}`
      return `${i ? 'L' : 'M'}${from}Q${px(x)} ${px(y)} ${to}`
    })
    return `${line.join('')}Z`
  }).join('')
}

const px = (n) => n.toFixed(1)

/** The corners of every outline, clockwise around the land: `{ at: [x, y] in cells, dir: the way on from there }`. */
function outlines(land) {
  const sides = sidesOf(land)
  const found = []
  while (sides.size) {
    const corners = []
    let at = sides.keys().next().value.split(',').map(Number)
    let dir = null
    while (sides.has(at.join())) {
      const next = takeSide(sides, at, dir)
      const to = [next[0] - at[0], next[1] - at[1]]
      if (!dir || to[0] !== dir[0] || to[1] !== dir[1]) corners.push({ at, dir: to })
      dir = to
      at = next
    }
    // The walk may have begun in the middle of a side.
    if (corners[0].dir.join() === corners.at(-1).dir.join()) corners.shift()
    found.push(corners)
  }
  return found
}

/** Every side between land and sea, clockwise: from a corner "x,y" to the corners it leads to. */
function sidesOf(land) {
  const isLand = (x, y) => land[y]?.[x] === '#'
  const sides = new Map()
  const add = (from, to) => sides.set(from.join(), [...(sides.get(from.join()) ?? []), to])
  land.forEach((row, y) => [...row].forEach((_, x) => {
    if (!isLand(x, y)) return
    if (!isLand(x, y - 1)) add([x, y], [x + 1, y])
    if (!isLand(x + 1, y)) add([x + 1, y], [x + 1, y + 1])
    if (!isLand(x, y + 1)) add([x + 1, y + 1], [x, y + 1])
    if (!isLand(x - 1, y)) add([x, y + 1], [x, y])
  }))
  return sides
}

/** Removes the side that goes on from `at`. Where two pieces of land touch with a corner there are two: the right turn stays on this one. */
function takeSide(sides, at, dir) {
  const ends = sides.get(at.join())
  const isRight = ([x, y]) => dir && (x - at[0]) * -dir[1] + (y - at[1]) * dir[0] > 0
  const [end] = ends.splice(Math.max(0, ends.findIndex(isRight)), 1)
  if (!ends.length) sides.delete(at.join())
  return end
}
