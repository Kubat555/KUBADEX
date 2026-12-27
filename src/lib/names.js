// How a Pokémon is named. Big line: the name of the species; small line: which form it is, nothing for the default one.
// Every function takes a row of loadRows() or eraRows().

export const nameOf = (row) => row.name
export const sublineOf = (row) => row.label

/** Both in one string, for titles, `alt` and `aria-label`: "Raichu (Alolan Form)", but "Mega Charizard X". */
export function fullNameOf({ name, label }) {
  if (!label) return name
  return label.includes(name) ? label : `${name} (${label})`
}
