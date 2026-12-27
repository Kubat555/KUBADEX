<script setup>
import { reactive, ref, shallowRef, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  artUrl, gameCryUrl, loadAbilityEffects, loadAbilityNames, loadDex, loadEntry, loadFrames, loadLocations, loadMoves,
  loadMovesOf, loadPokemon, loadRows,
} from '../lib/api'
import { cartridge, hasTools, rulesetOf } from '../lib/cartridges'
import { evolutionOf } from '../lib/evolution'
import { dexLabel, dexList, eraAbilities, eraRows, flavorOf, pickRow } from '../lib/gameDex'
import { fullNameOf, nameOf, sublineOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { drawingOf, placeIn } from '../lib/spriteBounds'
import { spriteSlot } from '../lib/spriteSets'
import { timeline } from '../lib/timeline'
import { lineEm, wordEm } from '../lib/titleSize'
import { matchupBuckets } from '../lib/typeChart'
import { dexNo, fmtMult, STAT_ORDER } from '../lib/utils'
import artworkBounds from '../data/artworkBounds.json'
import games from '../data/v2/games.json'
import typeCharts from '../data/v2/type-charts.json'
import porygonUrl from '../assets/shell/porygon2.webp'
import TypeBadge from '../components/TypeBadge.vue'
import StatBar from '../components/StatBar.vue'
import EvolutionTree from '../components/EvolutionTree.vue'
import Gen3Sections from '../components/Gen3Sections.vue'
import PokeballSpinner from '../components/PokeballSpinner.vue'
import PokemonForms from '../components/PokemonForms.vue'
import PokemonTimeline from '../components/PokemonTimeline.vue'
import Btn from '../components/ui/Btn.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import GameSprite from '../components/ui/GameSprite.vue'
import Icon from '../components/ui/Icon.vue'
import Segmented from '../components/ui/Segmented.vue'
import NotFoundView from './NotFoundView.vue'

const props = defineProps({
  game: { type: String, required: true },
  slug: { type: String, required: true }, // of the species
  form: { type: String, default: undefined }, // of ?form=; not from the route: its query is the next page's while this one fades out
})

const route = useRoute()
const router = useRouter()
const { t, locale } = useI18n()

// --- loading ---
// The page on screen stays (dimmed, aria-busy) while the next one loads. Every load gets a number and only the
// latest one may write, so flipping fast with ←/→ always ends on the entry the URL names, whatever order the answers come in.
const rows = shallowRef(null)
const dexes = shallowRef(null) // { game, list }: the regional dexes of the game, from loadDexes(); they come with the rows
const page = shallowRef(null) // what is on screen: loadPage() of one row in one game, so that all of it belongs together
const effects = shallowRef(null) // texts of all abilities
const loading = ref(false)
const failed = ref(false)
let lastRequest = 0

/** `[{ dex, file }]`, the default one first; none for National. */
function loadDexes(game) {
  const slugs = game === 'national' ? [] : cartridge(game).dexes
  return Promise.all(slugs.map(async (dex) => ({ dex, file: await loadDex(dex) })))
}

/** The dex that the page names, the first one with the species, and its number there: `{ dex, file, number }` or undefined. */
function regionalOf(species, list) {
  for (const { dex, file } of list) {
    const entry = file.find(([id]) => id === species)
    if (entry) return { dex, file, number: entry[1] }
  }
}

// --- Back and Forward between two pages of this kind ---
// The router returns to the saved place at once, while the page before is still on screen. The page that takes its place is
// longer or shorter, and the browser then keeps what is in view and not the number, so load() sets the place again.
const placesLeft = new Map() // position in the history → scrollY; history.state has only that of the entries left by a link
let entry = history.state?.position
let isReturn = false // the navigation that load() is called for
onBeforeRouteUpdate((to, from) => {
  placesLeft.set(entry, window.scrollY)
  // On Back and Forward the browser is already at the other entry, a link has not made its own yet. Another form keeps the
  // place where the visitor is, as in the router.
  isReturn = history.state?.position !== entry && to.path !== from.path
})
watch(() => route.fullPath, () => { entry = history.state?.position }, { flush: 'sync' })

/** The place of the page that the visitor returns to; undefined on every other way. */
function placeToReturn() {
  if (!isReturn) return undefined
  isReturn = false
  return placesLeft.get(history.state?.position) ?? history.state?.scroll?.top
}

// What the address names: { row }, { notInGame: row }, null = no such Pokémon; undefined until the rows are loaded.
const found = computed(() => (rows.value ? pickRow(rows.value, props.game, props.slug, props.form) : undefined))

async function load({ retry = false } = {}) {
  const request = ++lastRequest
  const isLatest = () => request === lastRequest
  const { game } = props
  const top = placeToReturn()
  loading.value = true
  if (!retry) failed.value = false // a retry keeps the error screen (its button busy) until the answer comes
  preloadArt()
  try {
    const [all, list] = await Promise.all([loadRows(), loadDexes(game)])
    if (!isLatest()) return
    rows.value = all
    dexes.value = { game, list }
    const row = found.value?.row
    const next = row ? await loadPage(row, game, list) : null
    if (!isLatest()) return
    page.value = next
    failed.value = false
    if (row && rulesetOf(game).abilities) loadEffects()
    if (top === undefined) return
    await nextTick()
    if (isLatest()) window.scrollTo(0, top)
  } catch {
    if (isLatest()) failed.value = true
  } finally {
    if (isLatest()) loading.value = false
  }
}

watch([() => props.game, () => props.slug, () => props.form], () => load(), { immediate: true })
const retry = () => load({ retry: true })

/** Everything the page shows at once, so that it does not grow afterwards. */
async function loadPage(row, game, dexesOfGame) {
  const { spriteSet, vg } = cartridge(game)
  const [entry, abilityNames, shinyFrames, v1, movedex, locations, movesOfForm] = await Promise.all([
    loadEntry(row.slug),
    loadAbilityNames(),
    spriteSlot(spriteSet).hasShiny ? loadFrames(spriteSet, true).catch(() => null) : null, // the page is fine without sprites
    hasTools(game) ? loadPokemon(row.species) : null,
    hasTools(game) ? loadMoves(vg) : null,
    hasTools(game) ? loadLocations(game) : null,
    hasTools(game) && !row.isDefault ? loadMovesOf(row.id, vg) : null,
  ])
  return {
    game,
    row,
    entry,
    abilityNames,
    hasShiny: Boolean(shinyFrames?.frames[row.slug]),
    regional: regionalOf(row.species, dexesOfGame),
    v1: v1 && {
      ...v1,
      baseExp: entry.baseExp[0][1],
      moves: movesOfForm ?? v1.moves,
      encounters: row.isDefault ? entry.encounters : v1.encounters, // v1 lacks the in-game trades; a form has only its own
      training: { ...v1.training, evYield: evYieldOf(entry) },
    },
    movedex,
    locations,
  }
}

/** The EV yield of Generation III, the first one with effort values: v1 has those of today, like the base experience. */
function evYieldOf({ evYield: [[, values]] }) {
  return Object.fromEntries(STAT_ORDER.map((stat, i) => [stat, values[i]]).filter(([, value]) => value))
}

// The artwork is asked for at once, by the address: on the first page the data that name it take a moment longer.
function preloadArt() {
  const form = props.form ?? games.defaultForms[props.slug]
  const slug = rows.value ? found.value?.row?.slug : form ? `${props.slug}-${form}` : props.slug
  if (slug) new Image().src = artUrl(slug)
}

async function loadEffects() {
  try {
    effects.value = await loadAbilityEffects()
  } catch {
    // the names stand without them, and the next page asks again
  }
}

// "<Name> · <game> — KUBADEX" (the route has no titleKey); the slug stands in until the rows are loaded
const pageTitle = computed(() => {
  const { name } = cartridge(props.game)
  if (found.value === null) return t('errors.notFound')
  if (failed.value) return t('errors.loadFailed')
  if (found.value?.notInGame) return notInGameText.value
  return `${found.value ? fullNameOf(found.value.row) : props.slug} · ${name}`
})
const notInGameText = computed(() => t('pokemon.notInGame', { name: fullNameOf(found.value.notInGame), game: cartridge(props.game).name }))
watch(pageTitle, (title) => {
  if (route.name === 'pokemon') document.title = `${title} — KUBADEX` // not while leaving for another page
}, { immediate: true })

const num = computed(() => new Intl.NumberFormat(locale.value))

// --- header ---
const shiny = ref(false)
watch(page, () => { shiny.value = false })
const SPRITE_TILE = { width: 128, height: 128 }
const spriteDrawing = shallowRef(undefined) // undefined until it is known
watch(page, async (shown) => {
  spriteDrawing.value = undefined
  if (!shown) return
  const drawing = await drawingOf(cartridge(shown.game).spriteSet, shown.row.slug)
  if (page.value === shown) spriteDrawing.value = drawing
})
const spritePlace = computed(() => placeIn(SPRITE_TILE, cartridge(page.value.game).spriteSet, spriteDrawing.value))
const spriteOptions = computed(() => [{ value: false, label: t('pokemon.normal') }, { value: true, label: t('pokemon.shiny') }])

const flavor = computed(() => flavorOf(page.value.entry, page.value.game))
// "Central Kalos #085, National #006"
const numbers = computed(() => {
  const { game, row, regional } = page.value
  return [
    ...(regional ? [{ dex: dexLabel(game, regional.dex, t), number: dexNo(regional.number) }] : []),
    { dex: t('pokemon.national'), number: dexNo(row.species) },
  ]
})
// the data count in decimetres and hectograms
const facts = computed(() => {
  const { height, weight, genus } = page.value.entry
  return [
    [t('pokemon.height'), t('pokemon.metres', { n: num.value.format(height / 10) })],
    [t('pokemon.weight'), t('pokemon.kilograms', { n: num.value.format(weight / 10) })],
    [t('pokemon.category'), genus.en],
  ]
})
// The artwork is a square file with the drawing in the middle, from 146 of 475 px high to all of them. The page gives the place
// to the drawing alone: its edges and its size as shares of the square, known before the picture is there.
const drawing = computed(() => {
  const { row } = page.value
  const [left, top, right, bottom] = (artworkBounds[row.id] ?? artworkBounds[row.species] ?? [0, 0, 0, 0]).map((edge) => edge / 100)
  return { '--x': left, '--y': top, '--w': 1 - left - right, '--h': 1 - top - bottom }
})
const brokenArt = reactive(new Set()) // slugs whose artwork did not load: the place stays, empty

// --- values of the era ---
const STATS_OF_GEN1 = ['hp', 'atk', 'def', 'special', 'spe']
const stats = computed(() => {
  const { stats: values } = page.value.row
  const names = values.length === STATS_OF_GEN1.length ? STATS_OF_GEN1 : STAT_ORDER
  return names.map((name, i) => ({ name, value: values[i] }))
})

const MATCHUP_ROWS = [[4, 'weak'], [2, 'weak'], [0.5, 'resist'], [0.25, 'resist'], [0, 'immune']]
const bucketRows = computed(() => {
  const { game, row, entry } = page.value
  const own = hasTools(game) ? eraAbilities(entry, game).map(({ slug }) => slug) : [] // Levitate, in the games with tools only
  const buckets = matchupBuckets(row.types, typeCharts[rulesetOf(game).typeChart], own)
  return MATCHUP_ROWS.map(([m, kind]) => ({ m, kind, types: buckets[m] })).filter(({ types }) => types.length)
})

// empty in the games without abilities; one that stands in two slots is told once
const abilities = computed(() => {
  const { game, entry, abilityNames } = page.value
  if (!rulesetOf(game).abilities) return []
  return eraAbilities(entry, game)
    .filter(({ slug }, i, all) => all.findIndex((other) => other.slug === slug) === i)
    .map(({ slug, hidden }) => ({ slug, hidden, name: abilityNames[slug] }))
})

// --- forms of the species in this game ---
// One link per label: both 10 % Formes of Zygarde have the same one, and both Mega Meowstic.
const forms = computed(() => {
  const { game, row } = page.value
  const byLabel = new Map()
  for (const form of eraRows(rows.value, game)) {
    if (form.species === row.species && (form === row || !byLabel.has(form.label))) byLabel.set(form.label, form)
  }
  return [...byLabel.values()]
})

// --- the family and the other generations ---
const family = computed(() => evolutionOf({ rows: rows.value, entry: page.value.entry, game: page.value.game }))
const stops = computed(() => timeline({ rows: rows.value, ...page.value }))

// --- previous / next ---
// The cards of the grid, in the order and with the numbers of the dex that the page names; by National number where it names
// none. From the requested entry, so a held arrow key keeps going while entries load. There are no arrows until the dexes of
// the game are loaded: those of the game before would lead back to it.
const species = computed(() => found.value?.row?.species)
const dexFile = computed(() => regionalOf(species.value, dexes.value?.list ?? [])?.file ?? null)
const cards = computed(() => (
  dexes.value?.game === props.game ? dexList(eraRows(rows.value, props.game), props.game, dexFile.value) : []
))
const position = computed(() => cards.value.findIndex(({ row }) => row.species === species.value))
const prev = computed(() => cards.value[position.value - 1])
const next = computed(() => (position.value === -1 ? undefined : cards.value[position.value + 1]))
const cardPath = ({ row }) => pokemonPath(props.game, row)
const siblings = computed(() => [
  { key: 'pokemon.prev', card: prev.value, icon: 'arrow-left' },
  { key: 'pokemon.next', card: next.value, icon: 'arrow-right' },
])

// ← / → flip between entries — not with a modifier (browser shortcuts), nor while typing, nor when a control used the key,
// nor behind an open dialog
function onArrows(e) {
  if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.defaultPrevented || e.isComposing) return
  if (document.querySelector('dialog[open]')) return
  const el = document.activeElement
  if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return
  const to = e.key === 'ArrowLeft' ? prev.value : e.key === 'ArrowRight' ? next.value : null
  if (to) router.push(cardPath(to))
}
onMounted(() => window.addEventListener('keydown', onArrows))
onBeforeUnmount(() => window.removeEventListener('keydown', onArrows))

// the cry of the time: the old games have the old sound
const crying = ref(false)
function playCry() {
  const { game, row } = page.value
  const audio = new Audio(gameCryUrl(cartridge(game).cry, row.id))
  crying.value = true
  audio.addEventListener('ended', () => (crying.value = false))
  audio.addEventListener('error', () => (crying.value = false))
  audio.play().catch(() => (crying.value = false))
}

const HEADING = 'font-display text-[2.875rem] lg:text-[4rem]'
// while the next Pokémon loads; after a short delay, so a quick load does not flicker
const dim = computed(() => ['transition-opacity duration-(--dur-2)', loading.value && 'opacity-50 delay-150'])
</script>

<template>
  <NotFoundView v-if="found === null" />

  <!-- the species exists, but not in this game: its shadow -->
  <section v-else-if="found?.notInGame" class="on-stripes overflow-clip">
    <div class="absent wrap relative flex min-h-svh flex-col gap-7 pt-7">
      <div class="@container relative z-1 lg:max-w-[52%]">
        <h1
          class="title-fit font-display leading-[0.8] tracking-[-0.01em] text-balance [--max:5.5rem] sm:[--max:7.5rem] lg:[--max:9.375rem]"
          :style="{ '--em': wordEm(notInGameText) }"
        >{{ notInGameText }}</h1>
      </div>
      <Btn primary :to="pokemonPath('national', found.notInGame)" class="relative z-1 self-start">
        {{ t('pokemon.openNational') }}<Icon name="arrow-right" />
      </Btn>
      <img
        :src="artUrl(found.notInGame.slug)" alt="" width="475" height="475"
        class="aspect-square w-full max-w-100 self-center opacity-30 brightness-0 lg:absolute lg:right-8 lg:max-w-118.75 xl:right-16"
        :class="{ invisible: brokenArt.has(found.notInGame.slug) }"
        @error="brokenArt.add(found.notInGame.slug)"
      />
    </div>
  </section>

  <div v-else :data-game="page?.game ?? game" :aria-busy="page ? loading : null">
    <!-- HERO -->
    <section class="on-stripes" :class="{ 'flex min-h-svh flex-col': failed || !page }">
      <div class="wrap pt-2 pb-7 sm:pb-10 lg:pt-4.5 lg:pb-15" :class="{ 'flex flex-1 flex-col': failed || !page }">
        <!-- over the name: its letters are higher than its line, and their invisible part would take the clicks -->
        <nav v-if="page || failed" :aria-label="t('pokemon.siblings')" class="relative z-1 -mx-[8px] flex min-h-12 items-center justify-between gap-2">
          <template v-for="{ key, card, icon } in siblings" :key="key">
            <RouterLink
              v-if="card"
              :to="cardPath(card)"
              :aria-label="t(key, { n: `${dexNo(card.number)} ${nameOf(card.row)}` })"
              class="press flex h-12 items-center gap-[10px] rounded-lg px-[8px] text-[min(0.875rem,4.4vw)] font-semibold sm:text-base"
              :class="{ 'flex-row-reverse': icon === 'arrow-right' }"
            >
              <Icon :name="icon" />
              <img
                :src="artUrl(card.row.slug)" alt="" width="40" height="40" fetchpriority="low" decoding="async"
                class="size-[40px] object-contain" :class="{ invisible: brokenArt.has(card.row.slug) }"
                @error="brokenArt.add(card.row.slug)"
              />
              <span>{{ dexNo(card.number) }}<span class="max-sm:hidden">&nbsp;{{ nameOf(card.row) }}</span></span>
            </RouterLink>
            <span v-else></span>
          </template>
        </nav>

        <EmptyState v-if="failed" :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')" class="flex-1 justify-center [&_p]:text-white">
          <template #picture><img :src="porygonUrl" alt="" width="128" height="128" class="pixelated" /></template>
          <template #actions>
            <Btn primary :disabled="loading" :aria-busy="loading" @click="retry">{{ t('common.retry') }}</Btn>
          </template>
        </EmptyState>

        <PokeballSpinner v-else-if="!page" :label="t('pokemon.opening')" class="flex-1 justify-center [&_p]:text-white" />

        <div v-else :class="dim">
          <!-- The name is as large as its line allows; from 1024px 20.75rem of it belong to the types and numbers beside it.
               Flabébé and Nidoran♀ are higher than capitals. -->
          <div class="@container mt-1.5 lg:mt-2.5">
            <div class="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:gap-8">
              <h1
                class="title-fit font-display leading-[0.78] tracking-[-0.01em] whitespace-nowrap [--max:8.25rem] sm:[--max:11.25rem]
                  lg:text-[min(13.25rem,(100cqi-20.75rem)/var(--em))]"
                :class="{ 'pt-[0.16em]': /[é♀♂]/.test(nameOf(page.row)) }"
                :style="{ '--em': lineEm(nameOf(page.row)) }"
              >{{ nameOf(page.row) }}</h1>
              <div class="kind flex flex-col gap-3">
                <p class="flex gap-2"><TypeBadge v-for="type in page.row.types" :key="type" :type="type" /></p>
                <p v-if="sublineOf(page.row)" class="font-display text-3xl leading-[0.9] text-balance">{{ sublineOf(page.row) }}</p>
                <p class="text-[1.0625rem] leading-tight font-semibold">
                  <template v-for="({ dex, number }, i) in numbers" :key="dex">{{ i ? ', ' : '' }}<span class="sm:whitespace-nowrap">{{ dex }} {{ number }}</span></template>
                </p>
              </div>
            </div>
          </div>

          <!-- phone: one column; from 640px picture and stats, the sprite, the texts; from 1024px the sprite under the stats;
               from 1280px texts, picture, stats. The last row takes what is over, so the texts of the abilities, which come
               later, move nothing. -->
          <div
            class="mt-5 grid grid-cols-1 gap-5 sm:mt-4.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,min(25rem,50%))] sm:items-start sm:gap-x-7 sm:gap-y-3.5 lg:mt-6.5
              xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)_minmax(0,23.75rem)] xl:grid-rows-[auto_1fr]
              min-[90rem]:grid-cols-[minmax(0,21.25rem)_minmax(0,1fr)_minmax(0,25rem)] min-[90rem]:gap-x-8"
          >
            <div class="artwork" :style="drawing">
              <img
                :src="artUrl(page.row.slug)" :alt="fullNameOf(page.row)" width="475" height="475"
                :class="{ invisible: brokenArt.has(page.row.slug) }"
                @error="brokenArt.add(page.row.slug)"
              />
            </div>

            <!-- how it looks and sounds in this game -->
            <div class="flex min-h-36 flex-wrap items-center justify-center gap-3 rounded-[10px] bg-control p-2 sm:max-lg:col-span-2 lg:col-start-2 xl:col-start-3 xl:row-start-2">
              <span class="flex size-[128px] shrink-0 items-center justify-center" :class="{ 'animate-marker': crying }">
                <GameSprite
                  v-if="spriteDrawing !== undefined"
                  :set="cartridge(page.game).spriteSet" :slug="page.row.slug" :shiny="shiny" v-bind="spritePlace" class="pointer-events-none items-center!"
                />
              </span>
              <div class="flex min-w-38 flex-1 flex-col gap-2 sm:max-lg:flex-row lg:pr-1.5">
                <Segmented
                  v-if="page.hasShiny" v-model="shiny" :options="spriteOptions" :label="t('pokemon.spriteLabel')"
                  class="sm:max-lg:flex-1 [&>button]:flex-1 [&>button]:px-2"
                />
                <Btn class="sm:max-lg:flex-1" :class="{ 'bg-white! text-on-light!': crying }" @click="playCry"><Icon name="sound" />{{ t('pokemon.cry') }}</Btn>
              </div>
            </div>

            <div
              class="texts flex flex-col gap-4.5 sm:max-xl:col-span-2 sm:max-xl:mt-4 sm:max-xl:grid sm:max-xl:grid-cols-2 sm:max-xl:gap-8
                xl:col-start-1 xl:row-span-2 xl:row-start-1 xl:gap-6"
            >
              <div class="flex flex-col gap-4.5 xl:gap-6" :class="{ 'sm:max-xl:contents': !abilities.length }">
                <p class="text-[1.0625rem] leading-normal text-pretty sm:text-xl sm:leading-normal">
                  {{ flavor.text }}
                  <span v-if="flavor.from !== page.game" class="mt-1 block text-[0.9375rem]">{{ t('pokemon.flavorFrom', { game: cartridge(flavor.from).name }) }}</span>
                </p>
                <dl class="flex flex-wrap content-start gap-x-5.5 gap-y-3.5">
                  <div v-for="[label, value] in facts" :key="label">
                    <dt class="text-sm">{{ label }}</dt>
                    <dd class="text-[1.1875rem] leading-snug font-bold">{{ value }}</dd>
                  </div>
                </dl>
              </div>
              <ul
                v-if="abilities.length" :aria-label="t('pokemon.abilities', abilities.length)"
                class="abilities flex flex-col gap-3 leading-[1.45] text-pretty"
              >
                <li v-for="a in abilities" :key="a.slug">
                  <strong class="font-bold">{{ a.hidden ? `${a.name} (${t('pokemon.hidden')})` : a.name }}.</strong>{{ effects ? ` ${effects[a.slug].short}` : '' }}
                </li>
              </ul>
            </div>

            <section class="rounded-[10px] bg-ground px-4.5 py-5 sm:col-start-2 sm:row-start-1 lg:px-7 lg:py-6.5 xl:col-start-3">
              <div class="flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 class="font-display text-[2.375rem]">{{ t('pokemon.sections.stats') }}</h2>
                <p class="text-[1.0625rem] font-bold whitespace-nowrap text-accent">{{ t('pokemon.total', { n: page.row.bst }) }}</p>
              </div>
              <ul class="mt-3 flex flex-col gap-2.75 lg:mt-3.5 lg:gap-3.5">
                <StatBar v-for="s in stats" :key="s.name" :label="t(`stats.${s.name}`)" :value="s.value" />
              </ul>
            </section>
          </div>
        </div>
      </div>
    </section>

    <div v-if="page && !failed" class="wrap flex flex-col gap-9 pt-8 pb-10 lg:gap-14 lg:pt-14 lg:pb-20" :class="dim">
      <!-- DAMAGE TAKEN: two groups are lines, more of them stand side by side as columns. Another form has another number of
           lines: the browser must hold on to the forms below, so that they stay under the mouse. -->
      <section class="flex flex-col gap-4 [overflow-anchor:none] lg:gap-5.5">
        <h2 :class="HEADING">{{ t('pokemon.sections.matchups') }}</h2>
        <ul class="flex flex-wrap gap-2.5 lg:flex-nowrap lg:gap-3.5">
          <li
            v-for="group in bucketRows" :key="group.m"
            class="on-panel flex w-full items-center gap-4 rounded-[10px] px-4 py-3.5 sm:max-lg:w-auto sm:max-lg:flex-auto
              lg:shrink lg:basis-0 lg:px-4.5 lg:py-5 min-[90rem]:px-5.5"
            :class="{ 'lg:flex-col lg:items-start lg:gap-3.5': bucketRows.length > 2 }"
            :style="{ flexGrow: Math.min(group.types.length, 8) + 1 }"
          >
            <p class="flex items-baseline gap-x-2.5 whitespace-nowrap max-lg:min-w-32 max-lg:flex-wrap max-sm:min-w-[min(8rem,47%)]">
              <span class="font-display text-[2.75rem] leading-[0.8] lg:text-5xl xl:text-[3.5rem] min-[90rem]:text-[4rem]" :class="group.m > 1 ? 'text-bad' : 'text-good'">×{{ fmtMult(group.m) }}</span>
              <span class="text-[0.9375rem] text-soft">{{ t(`pokemon.matchups.${group.kind}`) }}</span>
            </p>
            <p class="flex flex-wrap gap-1.5"><TypeBadge v-for="type in group.types" :key="type" :type="type" size="sm" /></p>
          </li>
        </ul>
      </section>

      <section v-if="forms.length > 1" class="flex flex-col gap-4 lg:gap-5.5">
        <h2 :class="HEADING">{{ t('pokemon.sections.forms') }}</h2>
        <PokemonForms :forms="forms" :current="page.row" :game="page.game" />
      </section>

      <section v-if="family" class="flex flex-col gap-4 lg:gap-5.5">
        <h2 :class="HEADING">{{ t('pokemon.sections.evolution') }}</h2>
        <EvolutionTree :node="family" :game="page.game" :species="page.row.species" />
      </section>

      <Gen3Sections v-if="page.v1" :entry="page.v1" :movedex="page.movedex" :locations="page.locations" :game="page.game" />

      <!-- with one stop it would only repeat the page -->
      <PokemonTimeline v-if="stops.length > 1" :stops="stops" :name="fullNameOf(page.row)" :entry="page.entry" :ability-names="page.abilityNames" />
    </div>
  </div>
</template>

<style scoped>
/* in the middle of the window, as the 404: the header takes its height off the lower part */
@media (width >= 64rem) {
  .absent { justify-content: center; padding-block: 3rem calc(3rem + var(--header)); }
  .absent img { inset-block: 0 var(--header); margin-block: auto; }
}
.kind {
  @media (40rem <= width < 64rem) { flex-direction: row; flex-wrap: wrap; align-items: center; column-gap: 1.25rem; }
  @media (width >= 64rem) { min-width: 18.75rem; flex: 1; padding-bottom: 0.375rem; }
}
/* The box of the drawing: as large as --wide, --high and the file allow (1.2 times its 475px, as in the mock-up). The empty
   edges of the square are cut off: they would catch the mouse over the neighbours and make a small phone scroll sideways. */
.artwork {
  --room: 100%;
  --wide: 330px;
  --high: 330px;
  position: relative;
  justify-self: center;
  width: min(var(--room), var(--wide), var(--high) * var(--w) / var(--h), 570px * var(--w));
  aspect-ratio: var(--w) / var(--h);
  overflow: clip;
  img {
    position: absolute;
    top: calc(-100% * var(--y) / var(--h));
    left: calc(-100% * var(--x) / var(--w));
    width: calc(100% / var(--w));
    max-width: none;
    height: calc(100% / var(--h));
  }
  @media (width >= 40rem) { --wide: 520px; --high: 340px; align-self: center; }
  /* from here on it starts under the name; one lower than Charizard has its middle where Charizard has it, beside the stats */
  @media (width >= 64rem) {
    --high: 475px;
    grid-row: span 2;
    align-self: start;
    margin-top: max(0px, min(var(--room), 517px) * (0.79 - var(--h) / var(--w)) / 2);
  }
  @media (width >= 80rem) { --room: 100% + 24px; grid-column: 2; grid-row: 1 / span 2; }
}
/* without abilities they are half as high as the picture beside them: in the middle of it */
@media (width >= 80rem) { .texts:not(:has(.abilities)) { min-height: 23rem; justify-content: center; } }
/* a line above them where they stand under something */
@media (width < 40rem) { .abilities { padding-top: 1rem; border-top: 2px solid rgb(255 255 255 / 0.22); } }
@media (width >= 80rem) { .abilities { padding-top: 1.375rem; border-top: 2px solid rgb(255 255 255 / 0.22); } }
</style>
