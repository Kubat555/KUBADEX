// One row per species, in the form that a game shows on its card: the same Deoxys in the picker, in the team and among the
// learners of a move.
import { dexList, eraRows } from './gameDex'

const cache = new WeakMap() // the array of eraRows() → its cards

/**
 * The cards of a Gen 3 game by National number, rows of eraRows(). The same array every time for the same game: the search
 * keeps its keys by the array. `row.species` is the number of the card, `row.id` that of the form.
 */
export function speciesCards(rows, game) {
  const list = eraRows(rows, game)
  if (!cache.has(list)) cache.set(list, dexList(list, game, null).map(({ row }) => row))
  return cache.get(list)
}
