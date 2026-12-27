// The pictures of a game: its box cover and the Pokémon that stands for it. The files are made by scripts/v2/tools/covers.mjs;
// National has none. Vite puts a hash into their names, so a browser may keep them for good.
const files = import.meta.glob('../assets/covers/*.avif', { eager: true, query: '?url', import: 'default' })

/** The square of a cover, 300×300: for every tile. Undefined for National. */
export const coverUrl = (game) => files[`../assets/covers/${game}.avif`]

/** The whole box, 600 px at most: 1:1 for the Game Boys, 9:8 for DS and 3DS, 0.62:1 for the Switch with transparent corners. */
export const boxUrl = (game) => files[`../assets/covers/${game}-box.avif`]

/** The Pokémon of the cover, by the slug of its artwork. */
export const HERO = {
  red: 'charizard',
  blue: 'blastoise',
  yellow: 'pikachu',
  gold: 'ho-oh',
  silver: 'lugia',
  crystal: 'suicune',
  ruby: 'groudon',
  sapphire: 'kyogre',
  emerald: 'rayquaza',
  firered: 'charizard',
  leafgreen: 'venusaur',
  diamond: 'dialga',
  pearl: 'palkia',
  platinum: 'giratina-origin',
  heartgold: 'ho-oh',
  soulsilver: 'lugia',
  black: 'reshiram',
  white: 'zekrom',
  'black-2': 'kyurem-black',
  'white-2': 'kyurem-white',
  x: 'xerneas',
  y: 'yveltal',
  'omega-ruby': 'groudon-primal',
  'alpha-sapphire': 'kyogre-primal',
  sun: 'solgaleo',
  moon: 'lunala',
  'ultra-sun': 'necrozma-dusk',
  'ultra-moon': 'necrozma-dawn',
  'lets-go-pikachu': 'pikachu-starter',
  'lets-go-eevee': 'eevee-starter',
  sword: 'zacian-crowned',
  shield: 'zamazenta-crowned',
  'brilliant-diamond': 'dialga',
  'shining-pearl': 'palkia',
  'legends-arceus': 'arceus',
  scarlet: 'koraidon',
  violet: 'miraidon',
  'legends-za': 'zygarde-50',
  national: 'mew',
}
