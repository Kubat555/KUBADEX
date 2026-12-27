// How a way to meet a Pokémon is shown at a place of the map: with an icon and a word.
import { locationsOf } from './encounters'

const ICONS = {
  walk: 'grass',
  surf: 'wave',
  seaweed: 'wave',
  'old-rod': 'rod',
  'good-rod': 'rod',
  'super-rod': 'rod',
  'feebas-tile-fishing': 'rod',
  'rock-smash': 'rock',
  static: 'star',
  gift: 'gift',
  'gift-egg': 'egg',
  'npc-trade': 'gift',
  'devon-scope': 'scope',
  pokeflute: 'sound',
  'wailmer-pail': 'wave',
  'roaming-grass': 'grass',
  'roaming-water': 'wave',
}

// On a route one walks through grass, in a cave through the cave; Artisan Cave belongs to the Battle Frontier.
const isCave = (place) => place.kind === 'cave' || locationsOf(place).some((slug) => slug.endsWith('-cave'))

/** `{ icon, key }`: an icon of icons.js and the key of the text. `place` is one of the map, or `{ slug }`. */
export function wayAt(method, place) {
  if (method === 'walk' && isCave(place)) return { icon: 'cave', key: 'methods.cave' }
  return { icon: ICONS[method], key: `methods.${method === 'walk' ? 'grass' : method}` }
}

// It is there once, and then for certain: "100%" would only look like a chance.
const ONCE = ['static', 'gift', 'gift-egg', 'npc-trade', 'devon-scope', 'pokeflute', 'wailmer-pail']

/** Does the chance of this way tell anything? That of the roaming ones does: they are not always on the route. */
export const hasChance = (method) => !ONCE.includes(method)
