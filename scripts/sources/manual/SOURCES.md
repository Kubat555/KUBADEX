# Manual tables of the v2 data build

What PokéAPI lacks or has wrong, plus the game list and the rules of each game. Read by `scripts/v2/*` in the `data` phase.
Edit by hand; a changed value needs its source in this file. The exceptions are `yields/*` and `bdsp-tms.json`: the tools in
`scripts/v2/tools/` write them from pinned Bulbapedia revisions, so change the tool and run it again.

Base data: `PokeAPI/pokeapi` @ `6b8db7f3cb31cfaa37cb74e5c3edff124bcba5ce`. Every slug here exists in its CSV: version groups,
versions, dexes, species, `pokemon`, `pokemon_forms`, moves, types. The only exceptions are the regions `kitakami`, `blueberry` and
`lumiose`, which PokéAPI does not have.

## Licences

- **Bulbapedia** (<https://bulbapedia.bulbagarden.net>): CC BY-NC-SA 2.5. The tables marked "Bulbapedia" are adapted from the pages
  below and stay under the same licence; this project is non-commercial.
- **PokéAPI**: BSD 3-Clause. **Pokémon Showdown**: MIT (only its keys are used here).
- Pokémon names and game facts belong to Nintendo, Game Freak and The Pokémon Company.

A revision opens as `https://bulbapedia.bulbagarden.net/w/index.php?oldid=<revid>`. The values were collected on 2026-10-26; the
revisions are the ones current on that day. The pages marked T were read by the tools on 2026-12-26, at exactly these revisions.

## Files

Version group = VG. `vgs` lists the VGs where a value applies. `null` accuracy = the move never misses.

| File | Content and how to apply it | Source |
|---|---|---|
| `cartridges.json` | 38 game versions, fields of `meta.cartridges` (National is added by the build). `name` = the English title without "Pokémon"; `short` = a code for the label of the cartridge, not unique; `platform` = `gb`, `gbc`, `gba`, `ds`, `3ds`, `switch`; `year` = of the release in North America; `color` = the version, `brand` = its VG; `versions` = the version and its DLC versions; `flavorOrder` = the version, then the others by distance of their VG `order`, at equal distance the same generation first, then the earlier game | VGs, versions, dexes, regions: PokéAPI. Regions of Scarlet/Violet and Legends: Z-A: own split for the maps. Years: Wikipedia, List of Pokémon video games, read on 2026-12-27. Colours: own choice after boxes and logos; Black 2 and White 2 have those of their `brand`, because their own dark blue and off-white look like Black and White. Codes: own choice |
| `rulesets.json` | 14 rulesets by the first VG of the group; `vg` = all VGs of the group (30, without `red-green-japan` and `blue-japan`), the other fields go to `meta.rulesets` | Bulbapedia, pages marked R below |
| `type-charts.json` | `chart[attacker][defender]`, a missing cell = 1 | Bulbapedia, Type/Type chart; equal to PokéAPI `type_efficacy` + `type_efficacy_past` |
| `hatch-steps.json` | steps = `mul` × (egg cycles + `add`), keys = `hatch` of a ruleset | Bulbapedia, Egg cycle and Template:Eggcyc. `bdsp`: only the 255 steps per cycle are sourced, `add` is taken from Generation IV (`unverified`) |
| `move-changes.json` | 46 changes missing in PokéAPI `move_changelog`, with its meaning: `old` applies in VGs with a lower `order` than `vg` | Bulbapedia, List of modified moves ("Between generations") |
| `move-overrides-za.json` | 8 values that differ only in Legends: Z-A; applied last | Bulbapedia, List of modified moves ("Within a generation"), Growth (move) |
| `megas-za.json` | the 49 new Mega forms: `za` = base game (26), `md` = Mega Dimension (23). PokéAPI puts all of them in `mega-dimension` | Bulbapedia, Mega Evolution |
| `stat-fixes.json` | `replacePast`: use instead of all `pokemon_stats_past` rows of the Pokémon, `until` = last generation; `statsBy`: only in `vgs`. A stat that is not listed keeps the current value | Bulbapedia, base stat lists VI to IX |
| `catch-rates.json` | catch rate of a species in `vgs`; elsewhere PokéAPI `capture_rate` is right. One row at most per species and VG | Bulbapedia, List of Pokémon by catch rate |
| `showdown-keys.json` | Showdown key → slug for keys that do not match by `[a-z0-9]`; for both `learnsets` and `formats-data`. A key without a form (`meowstic`) is the species: its default Pokémon | `pokemon-showdown@0.11.11`, mod `gen9legends`. `vivillon-*` are `pokemon_forms`, not `pokemon` |
| `effect-notes-fixes.json` | replaces the text of the same key in `move-effects.json`; with `vgs`, the note applies exactly there and not by the general rule | `source` of each entry |
| `yields/<list>.json` | base experience and EV yields by generation; written by `tools/repair-yields.mjs`; how to apply: notes below | Bulbapedia, List of Pokémon by effort value yield, six pages |
| `bdsp-tms.json` | the 100 TMs of Brilliant Diamond/Shining Pearl; use instead of PokéAPI `machines`, which has 17 of them and calls TM93–TM100 `hm01`–`hm08`. Written by `tools/bdsp-tms.mjs`. Its moves are exactly the ones PokéAPI `pokemon_moves` lists as learned by machine there | Bulbapedia, List of TMs in Pokémon Brilliant Diamond and Shining Pearl |
| `friendship.json` | friendship that an evolution needs, by generation; replaces every `minimum_happiness` of `pokemon_evolution`, where PokéAPI has one number for all games (160 in 17 rows of 20) | Bulbapedia, Friendship: "at least 220 friendship from Generations II to VII, or 160 friendship from Generation VIII onwards" |
| `evolution-overrides.json` | corrects the computed `until` of one `pokemon_evolution` row (evolved species, VG, trigger): VG `order`, `null` = still valid | Bulbapedia, Milotic (Pokémon) |

## Notes

- **Snap Trap** (Grass → Steel, Generation IX) is left out: the move is not in Scarlet/Violet, PokéAPI has Grass.
- **Cryogonal**: PokéAPI's Generation VI row says Attack 30; it was Defense that was 30, Attack was always 50.
- **Z-A stats**: Attack ×1.4 instead of Huge Power / Pure Power. Showdown's `gen9legends/pokedex.js` overrides only the three Megas
  (Starmie, Mawile, Medicham); Meditite and Medicham come from Bulbapedia.
- **Catch rates**, three kinds of rows:
  - changes between games. "Before game X" is written out as the VGs where the species has a learnset; Legends: Arceus has its own table;
  - rows with a `note` "PokéAPI has …": `capture_rate` is not always today's value. For Rayquaza, Necrozma, Basculin and the Cosmog line it
    is that of other games, for six Hisuian species that of Legends: Arceus, so the remaining games are listed too;
  - 241 rows of Legends: Arceus. Tornadus is the 242nd in the source, with the same 3 as in PokéAPI.

  Basculin changed in update 2.0.1 of Scarlet/Violet, so `scarlet-violet` has the new value.
  Not covered: Colosseum/XD; Dragonair 27 and Dragonite 9 in Yellow; rates of single forms (partner Pikachu and Eevee, Minior's core,
  Bloodmoon Ursaluna).
- **Effect 46** (Jump Kick, High Jump Kick): the note `46@black-white` of PokéAPI describes Generation V and later, while its short text
  describes Generations III and IV. Both are replaced. Generation I has its own correct note, `46@gold-silver`.
- **Milotic**: trading with a Prism Scale works from Black/White on, and the ORAS row (level up with high Beauty) must not end it. That row
  itself is limited to Omega Ruby/Alpha Sapphire (order 18). Not covered: Brilliant Diamond/Shining Pearl have Poffins, so Beauty should
  work there too, but PokéAPI has no such row.
- **Yields**: `{ "<pokemon slug>": { exp, ev: [HP, Atk, Def, Sp. Atk, Sp. Def, Speed], except? } }`.
  - Lists: `III` = Generations I–III (`ev` only from III on: I and II give the base stats of the defeated Pokémon), `IV`, `V-VI`,
    `VII` (with Let's Go), `VIII`, `IX`.
  - `except`: the `exp` or `ev` that replaces the general one in `vgs`.
  - A Pokémon without a key has the values of its species' default Pokémon in the same list: Bulbapedia gives a form its own row only
    when it differs. This does not cover the 49 Megas of `megas-za.json`: the lists do not have them, so their yield is unknown.
  - PokéAPI is not a substitute. `base_experience` mixes values of Generations VII, VIII and IX. `effort` has errors: in
    `pokemon_stats_past` for Raichu, Alakazam, Electrode, Delcatty and Beartic; in `pokemon_stats` for Hisuian Samurott, Lilligant
    and Braviary and for Bloodmoon Ursaluna. It also lacks old values: those of Hisuian species in Generation VIII, of Shaymin's Sky
    Forme in IV and of Aegislash's Blade Forme in VI (both had the yield of the default form then, as the rule above gives).
  - Left out: values no game has now (Treasures of Ruin 290 in Scarlet/Violet 1.0.0; partner Pikachu 112 and Eevee 65 before
    Pokémon HOME 1.2.0), and Cherrim's Sunshine Form, which is not a `pokemon` in PokéAPI: 158 as in the Overcast Form, but 182 in
    Legends: Arceus.

## Bulbapedia revisions

| Page | revid |
|---|---|
| Type/Type chart (R) | 4632925 |
| List of modified moves | 4652394 |
| Growth (move) | 4633662 |
| Jump Kick (move) | 4647449 |
| High Jump Kick (move) | 4651825 |
| List of Pokémon by catch rate | 4609622 |
| List of Pokémon by base stats in Generation VI | 4487481 |
| List of Pokémon by base stats in Generation VII | 4487480 |
| List of Pokémon by base stats in Generation VIII | 4487479 |
| List of Pokémon by base stats in Generation IX | 4621798 |
| Mega Evolution (R) | 4654681 |
| Milotic (Pokémon) | 4634482 |
| Egg cycle (R) | 4651977 |
| Template:Eggcyc | 3960565 |
| Stat (R) | 4649474 |
| Move category (R) | 4635410 |
| Ability (R) | 4652975 |
| Catch rate (R) | 4650772 |
| Shiny Pokémon (R) | 4651446 |
| Pokémon breeding (R) | 4636958 |
| Experience (R) | 4647633 |
| Friendship (R) | 4650075 |
| Critical hit (R) | 4614399 |
| Effort level (R) | 4642510 |
| Pokémon Legends: Z-A (R) | 4642635 |
| Pokémon Champions (R) | 4642514 |
| List of Pokémon by effort value yield in Generation III (T) | 4081751 |
| List of Pokémon by effort value yield in Generation IV (T) | 4081750 |
| List of Pokémon by effort value yield in Generations V and VI (T) | 4320818 |
| List of Pokémon by effort value yield in Generation VII (T) | 4320879 |
| List of Pokémon by effort value yield in Generation VIII (T) | 4324514 |
| List of Pokémon by effort value yield in Generation IX (T) | 4575864 |
| List of TMs in Pokémon Brilliant Diamond and Shining Pearl (T) | 4555033 |
| Shaymin (Pokémon) | 4668840 |
| Aegislash (Pokémon) | 4682033 |

## Box covers

`scripts/sources/covers/<slug>.webp`: the front of the American box of each game, whole, without a margin, WebP quality 95.
`node scripts/v2/tools/covers.mjs` makes the pictures of the site from them, `src/assets/covers`. The covers belong to Nintendo, Game
Freak and The Pokémon Company; if they ask, delete both folders: the site then shows the colour and the name of a game.

**Switch, 10 boxes**: Nintendo of America, `assets.nintendo.com`. The addresses, sizes and sha256 are in `tools/covers.mjs`;
`--download` fetches them (7.9 MB, 2026-12-27) and cuts off the white margin.

**The other 28**: `https://raw.githubusercontent.com/libretro-thumbnails/<repository>/<commit>/Named_Boxarts/<name>.png`, brought in
with `--import=<folder>` as `<slug>.png`. Every name begins with `Pokemon - `, those of the 3DS with `Pokemon `.

| Repository @ commit | Names |
|---|---|
| `Nintendo_-_Game_Boy` @ `2b0fccaf232a82c1070fb0a003ab75a355fc077a` | `Red Version`, `Blue Version`: `(USA, Europe) (SGB Enhanced)`; `Yellow Version - Special Pikachu Edition (USA, Europe) (CGB+SGB Enhanced)` |
| `Nintendo_-_Game_Boy_Color` @ `f83b3c7bdf65edefbccd419b1f6d745eb76988f3` | `Gold Version`, `Silver Version`: `(USA, Europe) (SGB Enhanced) (GB Compatible)`; `Crystal Version (USA)` |
| `Nintendo_-_Game_Boy_Advance` @ `a529df102e5d86724c112b0056cc9a81b60a2f58` | `Ruby Version`, `Sapphire Version`, `FireRed Version`, `LeafGreen Version`: `(USA, Europe) (Rev 1)`; `Emerald Version (USA, Europe)` |
| `Nintendo_-_Nintendo_DS` @ `8f6d7d7f04257e160a093489a3958f1d768c560c` | `Diamond Version (USA, Australia) (Rev 5)`, `Pearl Version (USA) (Rev 5)`, `Platinum Version (USA) (Rev 1)`, `HeartGold Version (USA)`, `SoulSilver Version (USA, Australia)`; `Black Version`, `White Version`, `Black Version 2`, `White Version 2`: `(USA, Europe) (NDSi Enhanced)` |
| `Nintendo_-_Nintendo_3DS` @ `a1e242aca9d194ba7c168e38e14c637ff206189f` | `X`, `Y`, `Omega Ruby`, `Alpha Sapphire`: `(USA)`; `Sun`, `Moon`, `Ultra Sun`, `Ultra Moon`: `(USA) (En,Ja,Fr,De,Es,It,Zh,Ko)` |

Black 2 is the Canadian box, with a rating in two languages.

## Pictures of the pages

`src/assets/shell`: eight front sprites of Emerald, frames of the atlases in `public/media/v2` (lossless WebP), and `kecleon.avif`, the
artwork of Kecleon (`public/media/v2/art/kecleon.avif`) made translucent except the eye and the zigzag, so that it takes the colour of
the wall behind it.
