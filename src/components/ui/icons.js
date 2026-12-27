// The icons of KUBADEX (no emoji in the UI), drawn in a square of 24. Icon.vue draws `line` as a stroke 2 wide with round
// ends, or `width` wide, and `fill` as a filled shape.

const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`

export const ICONS = {
  search: { line: `${circle(11, 11, 6.5)}M16 16l5 5` },
  filter: { line: 'M4 5h16l-6 7.5V19l-4-2v-4.5z' },
  close: { line: 'M6 6l12 12M18 6L6 18' },
  plus: { line: 'M12 5v14M5 12h14' },
  check: { line: 'M5 12.5l4.5 4.5L19 7.5' },
  sound: { line: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11' },
  dice: {
    line: `M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z${[[9, 9], [15, 15], [15, 9], [9, 15]].map(([x, y]) => circle(x, y, 0.8)).join('')}`,
  },
  flame: { line: 'M12.5 2.5c.4 3.6 5.5 6 5.5 11.5a6 6 0 0 1-12 0c0-2.6 1.2-4.4 2.6-5.7.1 1.7.8 2.8 1.9 3.4-.4-3.2.3-6.5 2-9.2z' },
  warn: { line: 'M12 4L2.5 20h19zM12 10.5V14M12 17v.01' },
  sparkle: { fill: 'M12 1.5c.9 6 4.5 9.6 10.5 10.5-6 .9-9.6 4.5-10.5 10.5-.9-6-4.5-9.6-10.5-10.5 6-.9 9.6-4.5 10.5-10.5z' },
  'arrow-left': { line: 'M20 12H4M10 6l-6 6 6 6' },
  'arrow-right': { line: 'M4 12h16M14 6l6 6-6 6' },
  'chevron-down': { line: 'M6 9l6 6 6-6' },

  // the menu
  list: { line: 'M4 6h16M4 12h16M4 18h16' },
  map: { line: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14' },
  swords: { line: 'M4 4l11 11M20 4L9 15M6 14l4 4M18 14l-4 4M4 20l3-3M20 20l-3-3' },
  more: { line: [5, 12, 19].map((x) => circle(x, 12, 1)).join('') },
  settings: { line: `M4 7h9M19 7h1M4 17h1M11 17h9${circle(16, 7, 2.6)}${circle(8, 17, 2.6)}` },
  cartridge: { line: 'M6 3h12v14l-2 4H8l-2-4zM9.5 7h5v5h-5z' },

  // the signs of the map: kinds of places and ways to meet a Pokémon. Filled, so that they can be read at 14px
  city: { fill: 'M12 2.5L22.5 12H19v9.5h-4.5V15h-5v6.5H5V12H1.5z' },
  cave: { fill: 'M1.5 21C1.5 10.5 5.5 3.5 12 3.5S22.5 10.5 22.5 21h-6c0-5.5-1.3-8.5-4.5-8.5S7.5 15.5 7.5 21z' },
  forest: { fill: 'M12 1.5l6 8h-3l5.5 7.5H14v5h-4v-5H3.5L9 9.5H6z' },
  landmark: { fill: 'M4 1.5h3V3h14l-3.5 5L21 13H7v9.5H4z' },
  star: { fill: 'M12 1.5l3.2 6.9 7.3.9-5.4 5.1 1.4 7.4L12 18.2l-6.5 3.6 1.4-7.4L1.5 9.3l7.3-.9z' },
  wave: {
    line: 'M1.5 9.5c2.6-3.3 5.2-3.3 7.8 0s5.2 3.3 7.8 0c1.7-2.2 3.5-2.9 5.4-2M1.5 17c2.6-3.3 5.2-3.3 7.8 0s5.2 3.3 7.8 0c1.7-2.2 3.5-2.9 5.4-2',
    width: 3,
  },
  grass: { fill: 'M4 21.5C4 15 2.7 10.5.5 7c4.5 2 7 5.5 7.8 9.5C8.6 11 9.7 6 12 2c2.3 4 3.4 9 3.7 14.5C16.5 12.5 19 9 23.5 7c-2.2 3.5-3.5 8-3.5 14.5z' },
  rod: { line: `${circle(15, 3.8, 2.3)}M15 6v9.5a5 5 0 0 1-10 0V11l4 4`, width: 2.6 },
  rock: { fill: 'M1.5 20.5l2.3-8.2L10 5.5l6.2 1.7L20 13l2.5 7.5zM8.5 12.5l3 3 1.5 5h1.8l-1.9-6-3.1-3.2z' },
  gift: {
    fill: 'M2 7h20v5H2zM3.5 13.5h7V22h-7zM13.5 13.5h7V22h-7z',
    line: 'M12 6.5C8 6.5 6 5 6.5 3.2S10.5 2 12 6.5c1.5-4.5 5-5.1 5.5-3.3S16 6.5 12 6.5z',
  },
  egg: { fill: 'M12 1.5c4.2 0 8 6.8 8 12.2a8 8 0 0 1-16 0C4 8.3 7.8 1.5 12 1.5z' },
  scope: { line: `${circle(6.5, 13, 4.5)}${circle(17.5, 13, 4.5)}M10.5 11.5h3M2 11l3-5M22 11l-3-5`, width: 2.8 },
}
