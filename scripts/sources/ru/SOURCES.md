# Russian names of the v2 data build

A snapshot of the official Russian names, collected once and committed; the build only reads it. All files are written by
`scripts/v2/snapshot-ru.mjs`, except `go-forms.json`, which is its input and edited by hand, and `effects/`, which holds our own
translations with their rules in `effects/glossary.md`. Do not edit the written files: change the tool and run it again.

## Sources

| Source | Pin | What |
|---|---|---|
| Bulbapedia, [List of Russian Pokémon names](https://bulbapedia.bulbagarden.net/w/index.php?oldid=4640552) | revid 4640552 (2026-10-03) | species names |
| Pokémon GO texts, [`PokeMiners/pogo_assets`](https://github.com/PokeMiners/pogo_assets), `Texts/Latest APK/JSON/i18n_russian.json` and `i18n_english.json` | `b0ab93f8c00bb6d7e5d099f9b9117fcaa33431b5` (2025-08-24) | everything else |
| `PokeAPI/pokeapi` | `6b8db7f3cb31cfaa37cb74e5c3edff124bcba5ce` | slugs and the English names for matching |

Snapshot taken on 2026-12-26.

- **Bulbapedia**: CC BY-NC-SA 2.5. `species.json` is adapted from the page above and stays under the same licence; this project is
  non-commercial.
- **Pokémon GO**: the texts belong to Niantic, Nintendo and The Pokémon Company. Only single names are taken; the text files
  themselves are never committed or published.

## Files

| File | Content | Entries |
|---|---|---|
| `species.json` | species id → name. Without #1009 Walking Wake and #1010 Iron Leaves: they have no official Russian name | 1023 |
| `genus.json` | species id → category for #1–#1008, then `pokemon` slug → category for forms that have their own one | 1008 + 23 |
| `genus-en-forms.json` | the English category of the same 23 forms; PokéAPI has categories only for species | 23 |
| `types.json` | type slug → name. Without Stellar: no official Russian name | 18 |
| `regions.json` | region slug → name, the regions of PokéAPI without Orre | 10 |
| `moves-hint.json` | move slug → name in GO | 324 |
| `items-hint.json` | item slug → name in GO | 41 |
| `go-forms.json` | form key in GO, `<species>_<form>` as in `pokemon_category_<species>_<form>` → `pokemon` slug | 50 |

A form without a key in `genus.json` has the category of its species.

## Notes

- **Names**: Bulbapedia and GO agree on all of #1–#1008, after two repairs of GO: a Latin "o" in Хо-Ох, Хакамо-о and Коммо-о, and a
  line break after Конкельдурр. Later species are not in GO, so their names come from Bulbapedia alone. The only Latin letter left is
  the "Z" of Поригон-Z.
- **Categories of forms**: GO has 50 form keys. They are written for the 21 species where a form differs from its species (Galarian,
  Hisuian and Paldean forms, Hoopa Unbound, both riders of Calyrex, Palafin). The other form keys repeat the category of the species.
- **Species without a key of their own**: GO has only form keys for #916, #925, #931, #964, #978, #982, #1007 and #1008. They take the
  category of their default form; for Palafin (#964) that is `palafin-zero`, "Покемон-Дельфин".
- **Gimmighoul** (#999): GO has the category of the Roaming Form, "Coin Hunter Pokémon", as the only one. The Chest Form, which is the
  default in PokéAPI, is the "Coin Chest Pokémon" in English and has no Russian text. `genus.json` keeps the text of GO for #999.
- **`go-forms.json`**: GO does not name its forms, so each key was identified by its English category and Pokédex text
  (`pokemon_desc_…`). Blue, yellow and white Squawkabilly and droopy and stretchy Tatsugiri follow the order of the forms in the
  games; their categories are equal, so a mistake there would change nothing.
- **Other places**: GO never names Lumiose City or Orre. Kitakami and Blueberry Academy occur only inside the names of avatar items,
  "Пальдейский рюкзак (Китаками)" and "(Академия Блуберри)"; they are not taken here.
- **Hints** are matched by the English name. GO has 419 move texts: 376 match, and they are 324 moves, because one move often has several
  keys (fast and charged). The other 43 are G-Max moves, "+" versions and the "Guard" and "Spirit" of Max Battles. Of 127 item texts 35
  match; three Poké Balls and the Meteorite have several slugs under one name in PokéAPI, so there are 41 entries.
