// A Pokémon through time: one stop for each generation that has it, and what changed since the stop before. Only facts:
// PokemonTimeline.vue makes the sentences, one for each `key` of `news`.
import typeCharts from '../data/v2/type-charts.json'
import { CARTRIDGES, cartridge, rulesetOf } from './cartridges'
import { eraAbilities, eraRows } from './gameDex'
import { defenseProfile } from './typeChart'
import { STAT_ORDER } from './utils'

// The game that stands for a generation is the first of these with the species in its Pokédex, so that the number is a real
// one. Omega Ruby is before X because it has all Mega Evolutions of Generation VI.
const FIRST_CHOICE = [
  'red', 'crystal', 'emerald', 'firered', 'platinum', 'heartgold', 'black', 'black-2', 'omega-ruby', 'x',
  'sun', 'ultra-sun', 'sword', 'brilliant-diamond', 'legends-arceus', 'legends-za', 'scarlet',
]
// The rest stands in for a Pokémon that no game above has: Deoxys of Ruby, Meltan of Let's Go.
const GAMES = [
  ...FIRST_CHOICE,
  ...CARTRIDGES.map(({ slug }) => slug).filter((slug) => slug !== 'national' && !FIRST_CHOICE.includes(slug)),
]
const GENERATIONS = [...new Set(CARTRIDGES.map(({ gen }) => gen))].map((gen) => ({
  gen,
  games: GAMES.filter((slug) => cartridge(slug).gen === gen),
}))

/**
 * The stops, the oldest first: `[{ game, gen, isHere, row, regional: { dex, number } | null, news: [{ key, params }] }]`.
 *
 * `rows` is the array of loadRows(), `row` that of the Pokémon or form on the page, from there or from eraRows(), `entry` its
 * file. `game` is the game of the page: it stands for its own generation and is the only stop with `isHere`; National is none.
 * `row` of a stop has the values of its game. A key is one of `pokemon.time` of the texts. In `params` are slugs, numbers and
 * labels of forms; `n` chooses singular or plural, `where` is the game of the generation that has it if that of the stop does not.
 */
export function timeline({ rows, row, entry, game }) {
  // eraRows() of a few rows: that of the whole index would build every Pokémon of 38 games for one page
  const forms = rows.filter(({ species }) => species === row.species)
  const rowIn = (slug) => eraRows(forms, slug).find((form) => form.slug === row.slug)

  const stops = GENERATIONS.flatMap(({ gen, games }) => {
    const having = games.filter(rowIn)
    if (!having.length) return []
    const first = having.find((slug) => FIRST_CHOICE.includes(slug) && numberIn(entry, slug)) ?? having[0]
    const shown = having.includes(game) ? game : first
    return [{ game: shown, gen, isHere: shown === game, row: rowIn(shown), regional: numberIn(entry, shown) }]
  })

  const abilityNews = followAbilities(entry)
  // The other forms are told on the page of the default one only.
  const formNews = followForms(({ gen }) => (row.isDefault ? otherForms(forms, row, gen) : []))
  let lastNews = null
  return stops.map((stop, i) => {
    const prev = stops[i - 1]
    const changes = [
      ...(prev ? [] : [fact('first')]),
      ...typeNews(prev, stop),
      ...statNews(prev, stop),
      ...abilityNews(prev, stop),
      ...damageNews(prev, stop, stops[i + 1]),
      ...formNews(prev, stop),
    ]
    const news = changes.length ? changes : lookNews(stop)
    if (news.length) lastNews = stop.game
    return { ...stop, news: news.length ? news : [fact('nothing', { game: lastNews })] }
  })
}

const fact = (key, params = {}) => ({ key: `pokemon.time.${key}`, params })

/** The first dex of a game that has the species, and its number there. */
function numberIn({ numbers = {} }, game) {
  const dex = cartridge(game).dexes.find((slug) => numbers[slug] !== undefined)
  return dex ? { dex, number: numbers[dex] } : null
}

const without = (list, other) => list.filter((item) => !other.includes(item))
const sameTypes = (a, b) => String(a.row.types) === String(b.row.types)

function typeNews(prev, stop) {
  if (!prev || sameTypes(prev, stop)) return []
  const types = without(stop.row.types, prev.row.types)
  const typesBefore = without(prev.row.types, stop.row.types)
  return [typesBefore.length ? fact('typeChanged', { types, typesBefore }) : fact('typeAdded', { types })]
}

// Generation I has one Special stat: hp, atk, def, special, spe.
const hasOneSpecial = ({ row }) => row.stats.length < STAT_ORDER.length

function statNews(prev, stop) {
  const now = stop.row.stats
  if (hasOneSpecial(stop)) return [fact('oneSpecial', { n: now[3] })]
  if (!prev) return []
  const isSplit = hasOneSpecial(prev)
  const [hp, atk, def, , spe] = prev.row.stats
  const before = isSplit ? [hp, atk, def, null, null, spe] : prev.row.stats
  const changes = STAT_ORDER
    .map((stat, i) => ({ stat, now: now[i], before: before[i] }))
    .filter((change) => change.before !== null && change.before !== change.now)
  return [
    ...(isSplit ? [fact('specialSplit', { spa: now[3], spd: now[4] })] : []),
    ...(changes.length ? [fact('stat', { changes })] : []),
  ]
}

/**
 * Compares with the last stop that had abilities: Let's Go and the Legends games have none. "Its first ability" is only for a
 * Pokémon older than abilities: an Alolan form that begins in Let's Go had one in Sun before.
 */
function followAbilities(entry) {
  let known = null
  let firstGen = null
  return (prev, stop) => {
    if (!prev) firstGen = stop.gen
    const { abilities: hasAbilities, hiddenAbilities } = rulesetOf(stop.game)
    if (!hasAbilities) {
      if (!prev) return [fact(stop.gen < 3 ? 'noAbilitiesYet' : 'noAbilities')]
      return rulesetOf(prev.game).abilities ? [fact('noAbilities')] : []
    }
    const slugsOf = (wantHidden) => [
      ...new Set(eraAbilities(entry, stop.game).filter(({ hidden }) => hidden === wantHidden).map(({ slug }) => slug)),
    ]
    const open = slugsOf(false)
    const hidden = hiddenAbilities ? slugsOf(true) : []
    const before = known
    known = { open, hidden: hidden.length ? hidden : (before?.hidden ?? []) }

    if (!before) {
      return [
        fact(firstGen < 3 ? 'firstAbility' : 'abilities', { abilities: open, n: open.length }),
        ...(prev && hidden.length ? [fact('hiddenAbility', { abilities: hidden })] : []),
      ]
    }
    const news = []
    const abilities = without(open, before.open)
    const abilitiesBefore = without(before.open, open)
    if (abilities.length && abilitiesBefore.length) news.push(fact('abilityReplaced', { abilities, abilitiesBefore }))
    else if (abilities.length) news.push(fact('newAbility', { abilities }))
    else if (abilitiesBefore.length) news.push(fact('abilityLost', { abilities: abilitiesBefore }))
    const newHidden = without(hidden, [...before.hidden, ...abilities])
    if (newHidden.length && before.hidden.length) {
      news.push(fact('hiddenChanged', { abilities: newHidden, abilitiesBefore: before.hidden }))
    } else if (newHidden.length) news.push(fact('hiddenAbility', { abilities: newHidden }))
    return news
  }
}

const damageTo = ({ game, row }) => defenseProfile(row.types, typeCharts[rulesetOf(game).typeChart])

/** Another table for the same types. With other types all of it is another one, and the type says that. */
function damageNews(prev, stop, next) {
  const now = damageTo(stop)
  const news = []
  const tell = (isNews, keyOf) => {
    const groups = new Map() // the sentence → its attacking types
    for (const [type, m] of Object.entries(now)) {
      if (!isNews(type, m)) continue
      const key = keyOf(type, m)
      const id = `${key} ${m}`
      if (!groups.has(id)) groups.set(id, { key, m, types: [] })
      groups.get(id).types.push(type)
    }
    for (const { key, m, types } of groups.values()) news.push(fact(key, { types, m, n: types.length }))
  }
  if (prev && sameTypes(prev, stop)) {
    const before = damageTo(prev)
    tell(
      (type, m) => m !== (before[type] ?? 1), // no `before`: a type that this generation brings, Steel, Dark or Fairy
      (type, m) => {
        if (m === 0) return 'noDamage'
        if (before[type] === undefined) return 'damage'
        return m === 1 ? 'damageNormal' : 'damageNow'
      },
    )
  }
  // The first table has no other one before it: of it only what will change is told.
  if (stop.gen === 1 && next && sameTypes(stop, next)) {
    const later = damageTo(next)
    tell((type, m) => m !== 1 && m !== later[type], (type, m) => (m === 0 ? 'noDamage' : 'damage'))
  }
  return news
}

// Not told: bigger copies met only in battle, a second Zygarde that looks like the first, and the partners of Let's Go: Partner
// Eevee is in Let's Go, Eevee! only, and the data know just the pair of games.
const isExtra = ({ form }) => /(^|-)(totem|starter)(-|$)|-power-construct$/.test(form)
const isMega = ({ form }) => /(^|-)mega(-|$)/.test(form)
const isGmax = ({ form }) => /(^|-)gmax$/.test(form)

/**
 * The other forms of a species in a whole generation, `[{ label, form, games }]`, one for each label. The games of a
 * generation have different ones: with the game of the stop alone a Mega Evolution of Omega Ruby would first appear in Sun.
 */
function otherForms(forms, { slug }, gen) {
  const byLabel = new Map()
  for (const game of GENERATIONS.find((generation) => generation.gen === gen).games) {
    for (const { slug: other, label, form } of eraRows(forms, game)) {
      if (other === slug || isExtra({ form })) continue
      if (!byLabel.has(label)) byLabel.set(label, { label, form, games: [] })
      byLabel.get(label).games.push(game)
    }
  }
  return [...byLabel.values()]
}

function followForms(formsOf) {
  const seen = new Set() // labels
  let before = []
  return (prev, stop) => {
    const forms = formsOf(stop)
    const news = prev ? changes(before, forms, stop) : forms.length ? [fact('forms', { n: forms.length + 1 })] : []
    for (const { label } of forms) seen.add(label)
    before = forms
    return news
  }

  function changes(old, forms, stop) {
    const labels = (list) => list.map(({ label }) => label)
    const isNew = ({ label }) => !seen.has(label)
    // the other game of the generation that has all of them, or null
    const whereIs = (list) => {
      const places = new Set(list.map(({ games }) => (games.includes(stop.game) ? null : games[0])))
      return places.size === 1 ? [...places][0] : null
    }
    const news = []

    const megas = forms.filter(isMega)
    const oldMegas = old.filter(isMega)
    const newMegas = megas.filter(isNew)
    const knownMegas = megas.filter((mega) => !isNew(mega))
    if (oldMegas.length && !megas.length) news.push(fact('megaGone', { n: oldMegas.length }))
    if (knownMegas.length && !oldMegas.length) {
      news.push(fact('megaBack', { n: knownMegas.length, where: whereIs(knownMegas) }))
    }
    if (newMegas.length) {
      const where = whereIs(newMegas)
      const { name } = stop.row
      if (knownMegas.length || (newMegas.length === 1 && newMegas[0].label !== `Mega ${name}`)) {
        news.push(fact('megaNew', { forms: labels(newMegas), where }))
      } else if (newMegas.length === 1) news.push(fact('mega', { where }))
      else if (newMegas.length === 2 && newMegas.every(({ label }) => / [XY]$/.test(label))) news.push(fact('megaXY', { where }))
      else news.push(fact('megaMany', { n: newMegas.length, where }))
    }

    const gmax = forms.filter(isGmax)
    const oldGmax = old.filter(isGmax)
    if (oldGmax.length && !gmax.length) news.push(fact('gmaxGone'))
    if (gmax.length && gmax.every(isNew)) news.push(fact('gmax', { where: whereIs(gmax) }))

    const isOther = (form) => !isMega(form) && !isGmax(form)
    const gone = old.filter((form) => isOther(form) && !forms.some(({ label }) => label === form.label))
    const fresh = forms.filter((form) => isOther(form) && isNew(form))
    if (gone.length) news.push(fact(gone.length > 2 ? 'formsGone' : 'formGone', { forms: labels(gone), n: gone.length }))
    if (fresh.length) {
      news.push(fact(fresh.length > 2 ? 'formsNew' : 'formNew', { forms: labels(fresh), n: fresh.length, where: whereIs(fresh) }))
    }
    return news
  }
}

/** Where nothing else changed, Generations IV to VI still have a new picture. */
function lookNews({ gen }) {
  if (gen < 4 || gen > 6) return []
  return [fact(gen === 6 ? 'model' : 'newSprite'), fact('same')]
}
