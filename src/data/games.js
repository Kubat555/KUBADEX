// The five Gen 3 versions, in release-pair order.
export const GAMES = {
  ruby: { label: 'Ruby', vg: 'ruby-sapphire', region: 'hoenn' },
  sapphire: { label: 'Sapphire', vg: 'ruby-sapphire', region: 'hoenn' },
  emerald: { label: 'Emerald', vg: 'emerald', region: 'hoenn' },
  firered: { label: 'FireRed', vg: 'firered-leafgreen', region: 'kanto' },
  leafgreen: { label: 'LeafGreen', vg: 'firered-leafgreen', region: 'kanto' },
}

export const GAME_ORDER = ['ruby', 'sapphire', 'emerald', 'firered', 'leafgreen']

export const VERSION_GROUPS = {
  'ruby-sapphire': { label: 'Ruby / Sapphire' },
  emerald: { label: 'Emerald' },
  'firered-leafgreen': { label: 'FireRed / LeafGreen' },
}

// Encounter method -> pixel icon name for <Icon :name>. A method without an entry shows no icon.
export const METHOD_ICON_NAMES = {
  walk: 'grass',
  surf: 'wave',
  'old-rod': 'rod',
  'good-rod': 'rod',
  'super-rod': 'rod',
  'rock-smash': 'rock',
  gift: 'gift',
  'gift-egg': 'egg',
  'only-one': 'star',
  'feebas-tile-fishing': 'rod',
  seaweed: 'wave',
}
