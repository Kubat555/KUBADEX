export const dexNo = (n) => '#' + String(n).padStart(3, '0')

export const STAT_ORDER = ['hp', 'atk', 'def', 'spa', 'spd', 'spe']

/** The fill of the bar of a base stat: 100 and more stand out. */
export const statColor = (v) => (v >= 100 ? 'var(--color-accent)' : 'var(--bar)')

/** A damage multiplier as text; the caller writes the × before it. */
export const fmtMult = (m) => (m === 0.5 ? '½' : m === 0.25 ? '¼' : String(m))
