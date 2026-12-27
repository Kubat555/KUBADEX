// Gen 3 type effectiveness (17 types — no Fairy; Steel still resists Ghost & Dark).
// chart[attacker][defender] = multiplier; missing = 1.
export const TYPES = [
  'normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground',
  'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel',
]

const chart = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2 },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5 },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5, steel: 0.5 },
  dragon: { dragon: 2, steel: 0.5 },
  dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, steel: 0.5 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5 },
}

export const effectiveness = (attacker, defender) => chart[attacker]?.[defender] ?? 1

// The species of Gen 3 whose only ability is Levitate: Gastly, Haunter, Gengar, Koffing, Weezing, Misdreavus, Unown, Vibrava,
// Flygon, Lunatone, Solrock, Baltoy, Claydol, Duskull, Chimecho, Latias, Latios.
export const LEVITATES = [92, 93, 94, 109, 110, 200, 201, 329, 330, 337, 338, 343, 344, 355, 358, 380, 381]

/** `abilities` for defenseProfile() where the files of the Pokémon are not loaded: the rows of loadRows() have no abilities. */
export const knownAbilities = (species) => (LEVITATES.includes(species) ? ['levitate'] : [])

/**
 * Defensive multipliers for a pokemon's type combo: { typeName: multiplier }. `era`: a chart of type-charts.json.
 * `abilities`: the slugs of all it can have. If the only one is Levitate, Ground moves never hit it.
 */
export function defenseProfile(types, era = { types: TYPES, chart }, abilities = []) {
  const out = {}
  for (const atk of era.types) {
    let m = 1
    for (const def of types) m *= era.chart[atk]?.[def] ?? 1
    out[atk] = m
  }
  if (abilities.length === 1 && abilities[0] === 'levitate') out.ground = 0
  return out
}

/** Group a defense profile into buckets for display. */
export function matchupBuckets(types, era, abilities = []) {
  const profile = defenseProfile(types, era, abilities)
  const buckets = { 4: [], 2: [], 0.5: [], 0.25: [], 0: [] }
  for (const [t, m] of Object.entries(profile)) if (m !== 1) buckets[m]?.push(t)
  return buckets
}
