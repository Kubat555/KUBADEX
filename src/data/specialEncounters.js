// Curated obtain-notes for pokemon with no (or incomplete) wild encounter data:
// starters, gifts, fossils, statics and events. Keyed by national dex id.
// Each note: { games: [version ids] | 'all', note }
const SPECIAL_ENCOUNTERS = {
  1: [{ games: ['firered', 'leafgreen'], note: 'Starter — choose Bulbasaur from Prof. Oak in Pallet Town' }],
  4: [{ games: ['firered', 'leafgreen'], note: 'Starter — choose Charmander from Prof. Oak in Pallet Town' }],
  7: [{ games: ['firered', 'leafgreen'], note: 'Starter — choose Squirtle from Prof. Oak in Pallet Town' }],
  106: [{ games: ['firered', 'leafgreen'], note: 'Gift — choose Hitmonlee at the Saffron City Fighting Dojo' }],
  107: [{ games: ['firered', 'leafgreen'], note: 'Gift — choose Hitmonchan at the Saffron City Fighting Dojo' }],
  131: [{ games: ['firered', 'leafgreen'], note: 'Gift — from the man on Silph Co. 7F' }],
  133: [{ games: ['firered', 'leafgreen'], note: 'Gift — top floor of Celadon Mansion (back entrance)' }],
  137: [{ games: ['firered', 'leafgreen'], note: 'Prize — Celadon Game Corner (6,500 / 9,999 coins)' }],
  138: [{ games: ['firered', 'leafgreen'], note: 'Fossil — choose the Helix Fossil in Mt. Moon, revive on Cinnabar Island' }],
  140: [{ games: ['firered', 'leafgreen'], note: 'Fossil — choose the Dome Fossil in Mt. Moon, revive on Cinnabar Island' }],
  142: [{ games: ['firered', 'leafgreen'], note: 'Fossil — revive the Old Amber from Pewter Museum on Cinnabar Island' }],
  143: [{ games: ['firered', 'leafgreen'], note: 'Static — sleeping on Routes 12 & 16, wake with the Poké Flute' }],
  150: [{ games: ['firered', 'leafgreen'], note: 'Static — Cerulean Cave B1F after the Sevii Islands quest (Lv. 70)' }],
  151: [{ games: ['emerald'], note: 'Event — Faraway Island (Old Sea Map event item)' }],
  175: [{ games: ['firered', 'leafgreen'], note: 'Gift egg — from the old man near Water Labyrinth (Five Island)' }],
  243: [{ games: ['firered', 'leafgreen'], note: 'Roaming Kanto after the Sevii quest (if you chose Squirtle)' }],
  244: [{ games: ['firered', 'leafgreen'], note: 'Roaming Kanto after the Sevii quest (if you chose Bulbasaur)' }],
  245: [{ games: ['firered', 'leafgreen'], note: 'Roaming Kanto after the Sevii quest (if you chose Charmander)' }],
  249: [{ games: ['emerald', 'firered', 'leafgreen'], note: 'Event — Navel Rock (MysticTicket)' }],
  250: [{ games: ['emerald', 'firered', 'leafgreen'], note: 'Event — Navel Rock (MysticTicket)' }],
  252: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Starter — choose Treecko from Prof. Birch on Route 101' }],
  255: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Starter — choose Torchic from Prof. Birch on Route 101' }],
  258: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Starter — choose Mudkip from Prof. Birch on Route 101' }],
  345: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Fossil — choose the Root Fossil on Route 111 desert, revive in Rustboro (Devon Corp.)' }],
  347: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Fossil — choose the Claw Fossil on Route 111 desert, revive in Rustboro (Devon Corp.)' }],
  351: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Gift — Weather Institute on Route 119 after defeating Team Aqua/Magma' }],
  360: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Gift egg — from the old woman in Lavaridge Town' }],
  374: [{ games: ['ruby', 'sapphire', 'emerald'], note: "Gift — Poké Ball in Steven's house in Mossdeep City after the Elite Four" }],
  377: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Static — Desert Ruins after solving the Sealed Chamber puzzle (Lv. 40)' }],
  378: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Static — Island Cave after solving the Sealed Chamber puzzle (Lv. 40)' }],
  379: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Static — Ancient Tomb after solving the Sealed Chamber puzzle (Lv. 40)' }],
  380: [
    { games: ['sapphire'], note: 'Roams Hoenn after the Elite Four' },
    { games: ['emerald'], note: 'Roams Hoenn after the Elite Four (if you pick "Red" on TV), or Southern Island via Eon Ticket' },
  ],
  381: [
    { games: ['ruby'], note: 'Roams Hoenn after the Elite Four' },
    { games: ['emerald'], note: 'Roams Hoenn after the Elite Four (if you pick "Blue" on TV), or Southern Island via Eon Ticket' },
  ],
  382: [
    { games: ['sapphire'], note: 'Static — Cave of Origin, Sootopolis City (Lv. 45)' },
    { games: ['emerald'], note: 'Static — Marine Cave after the Sootopolis events (Lv. 70)' },
  ],
  383: [
    { games: ['ruby'], note: 'Static — Cave of Origin, Sootopolis City (Lv. 45)' },
    { games: ['emerald'], note: 'Static — Terra Cave after the Sootopolis events (Lv. 70)' },
  ],
  384: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Static — top of the Sky Pillar (Lv. 70; Lv. 70 mid-story in Emerald)' }],
  385: [{ games: ['ruby', 'sapphire', 'emerald'], note: 'Event — bonus disc / distribution event only' }],
  386: [{ games: ['firered', 'leafgreen', 'emerald'], note: 'Event — Birth Island (AuroraTicket)' }],
}

/** The notes about a Pokémon in one game. */
export const specialFor = (id, game) =>
  (SPECIAL_ENCOUNTERS[id] ?? []).filter(({ games }) => games === 'all' || games.includes(game))
