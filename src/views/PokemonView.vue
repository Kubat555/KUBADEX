<script setup>
import { ref, shallowRef, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  artUrl, gameCryUrl, loadAbilityEffects, loadAbilityNames, loadDex, loadEntry, loadFrames, loadLocations, loadMoves,
  loadMovesOf, loadPokemon, loadRows,
} from '../lib/api'
import { cartridge, hasTools, rulesetOf } from '../lib/cartridges'
import { evolutionOf } from '../lib/evolution'
import { dexLabel, dexList, eraAbilities, eraRows, pickRow } from '../lib/gameDex'
import { fullNameOf, nameOf, sublineOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { spriteSlot } from '../lib/spriteSets'
import { timeline } from '../lib/timeline'
import { matchupBuckets } from '../lib/typeChart'
import { dexNo, STAT_ORDER } from '../lib/utils'
import { GAME_ORDER } from '../data/games'
import { specialFor } from '../data/specialEncounters'
import games from '../data/v2/games.json'
import typeCharts from '../data/v2/type-charts.json'
import TypeBadge from '../components/TypeBadge.vue'
import StatBar from '../components/StatBar.vue'
import EvolutionTree from '../components/EvolutionTree.vue'
import GameTabs from '../components/GameTabs.vue'
import Gen3Sections from '../components/Gen3Sections.vue'
import PokeballSpinner from '../components/PokeballSpinner.vue'
import PokemonTimeline from '../components/PokemonTimeline.vue'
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

// What the address names: { row }, { notInGame: row }, null = no such Pokémon; undefined until the rows are loaded.
const found = computed(() => (rows.value ? pickRow(rows.value, props.game, props.slug, props.form) : undefined))

async function load({ retry = false } = {}) {
  const request = ++lastRequest
  const isLatest = () => request === lastRequest
  const { game } = props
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
  if (found.value?.notInGame) return t('pokemon.notInGame', { name: fullNameOf(found.value.notInGame), game: name })
  return `${found.value ? fullNameOf(found.value.row) : props.slug} · ${name}`
})
watch(pageTitle, (title) => {
  if (route.name === 'pokemon') document.title = `${title} — KUBADEX` // not while leaving for another page
}, { immediate: true })

const num = computed(() => new Intl.NumberFormat(locale.value))

// --- header ---
const shiny = ref(false)
watch(page, () => { shiny.value = false })
const spriteOptions = computed(() => [{ value: false, label: t('pokemon.normal') }, { value: true, label: t('pokemon.shiny') }])

// the game's own text, or that of the closest game that has one
const flavor = computed(() => {
  const { game, entry } = page.value
  const from = cartridge(game).flavorOrder.find((version) => entry.flavor[version])
  return { from, text: entry.flavor[from] }
})

const versionsWithData = computed(() => {
  const { encounters, id } = page.value.v1
  return GAME_ORDER.filter((v) => encounters[v]?.length || specialFor(id, v).length)
})

// --- values of the era ---
const STATS_OF_GEN1 = ['hp', 'atk', 'def', 'special', 'spe']
const stats = computed(() => {
  const { stats: values } = page.value.row
  const names = values.length === STATS_OF_GEN1.length ? STATS_OF_GEN1 : STAT_ORDER
  return names.map((name, i) => ({ name, value: values[i] }))
})

const MATCHUP_ROWS = [[4, 'weak'], [2, 'weak'], [0.5, 'resist'], [0.25, 'resist'], [0, 'immune']]
const MATCHUP_COLOR = { weak: 'text-bad', resist: 'text-good', immune: 'text-immune' }
const bucketRows = computed(() => {
  const { game, row, entry } = page.value
  const own = hasTools(game) ? eraAbilities(entry, game).map(({ slug }) => slug) : [] // Levitate, in the games with tools only
  const buckets = matchupBuckets(row.types, typeCharts[rulesetOf(game).typeChart], own)
  return MATCHUP_ROWS.map(([m, kind]) => ({ m, kind, types: buckets[m] })).filter((r) => r.types.length)
})

// empty in the games without abilities
const abilities = computed(() => {
  const { game, entry, abilityNames } = page.value
  if (!rulesetOf(game).abilities) return []
  return eraAbilities(entry, game).map(({ slug, hidden }) => ({ slug, hidden, name: abilityNames[slug] }))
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

// ← / → flip between entries — not with a modifier (browser shortcuts), nor while typing, nor when a control used the key
function onArrows(e) {
  if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.defaultPrevented || e.isComposing) return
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

const BUTTON = 'inline-flex h-10 items-center rounded-lg border border-line-strong bg-surface-2 px-4 font-display text-base uppercase tracking-[1px] text-ink transition-colors duration-(--dur-1) hover:border-dexglow active:translate-y-px disabled:opacity-60'
</script>

<template>
  <NotFoundView v-if="found === null" />

  <!-- the species exists, but not in this game -->
  <div v-else-if="found?.notInGame" class="wrap max-w-2xl py-6">
    <EmptyState :title="t('pokemon.notInGame', { name: fullNameOf(found.notInGame), game: cartridge(game).name })">
      <template #actions>
        <RouterLink :to="pokemonPath('national', found.notInGame)" :class="BUTTON">{{ t('pokemon.openNational') }}</RouterLink>
      </template>
    </EmptyState>
  </div>

  <div v-else class="wrap space-y-5 py-6">
    <!-- prev / next -->
    <nav v-if="page || failed" :aria-label="t('pokemon.siblings')" class="flex min-h-8 items-center justify-between">
      <RouterLink
        v-if="prev" :to="cardPath(prev)" :aria-label="t('pokemon.prev', { n: dexNo(prev.number) })"
        class="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm text-muted transition-colors duration-(--dur-1) hover:text-ink"
      ><Icon name="arrow-left" /><span class="num">{{ dexNo(prev.number) }}</span></RouterLink>
      <span v-else></span>
      <RouterLink
        v-if="next" :to="cardPath(next)" :aria-label="t('pokemon.next', { n: dexNo(next.number) })"
        class="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm text-muted transition-colors duration-(--dur-1) hover:text-ink"
      ><span class="num">{{ dexNo(next.number) }}</span><Icon name="arrow-right" /></RouterLink>
    </nav>

    <EmptyState v-if="failed" :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')">
      <template #actions>
        <button type="button" :disabled="loading" :aria-busy="loading" :class="BUTTON" @click="retry">{{ t('common.retry') }}</button>
      </template>
    </EmptyState>

    <PokeballSpinner v-else-if="!page" :label="t('pokemon.opening')" />

    <!-- dimmed (after a short delay, so a quick load does not flicker) while the next entry loads -->
    <div
      v-else
      :data-game="page.game"
      class="space-y-5 transition-opacity duration-(--dur-2)"
      :class="loading ? 'opacity-50 delay-150' : ''"
      :aria-busy="loading"
    >
      <!-- HERO -->
      <section
        class="animate-fadeup relative overflow-hidden rounded-2xl border border-line bg-surface-1 p-6 sm:p-8"
        :style="{ '--t': `var(--color-type-${page.row.types[0]})` }"
      >
        <!-- type band along the top edge, one segment per type -->
        <div aria-hidden="true" class="absolute inset-x-0 top-0 flex h-1">
          <span v-for="ty in page.row.types" :key="ty" class="flex-1" :style="{ background: `var(--color-type-${ty})` }"></span>
        </div>
        <!-- the number in the dex of the game as a graphic: big pixel digits in the type colour with a hard pixel shadow -->
        <div
          aria-hidden="true"
          class="pointer-events-none absolute top-5 right-5 hidden select-none font-display text-[64px] leading-none sm:block lg:top-7 lg:right-8 lg:text-8xl"
          :style="{ color: 'color-mix(in srgb, var(--t) 30%, transparent)', textShadow: '4px 4px 0 color-mix(in srgb, var(--t) 12%, transparent)' }"
        >{{ dexNo(page.regional?.number ?? page.row.species) }}</div>

        <div class="relative grid gap-6 lg:grid-cols-[280px_1fr]">
          <!-- artwork, game sprite, cry -->
          <div class="flex flex-col items-center">
            <img :src="artUrl(page.row.slug)" :alt="fullNameOf(page.row)" class="size-56 object-contain drop-shadow-[0_8px_24px_rgba(0,0,0,0.5)]" />
            <div class="mt-3 flex flex-col items-center gap-2 rounded-xl border border-line bg-bg/40 p-2">
              <GameSprite
                :set="cartridge(page.game).spriteSet" :slug="page.row.slug" :shiny="shiny"
                :class="crying ? 'animate-marker' : ''"
              />
              <Segmented v-if="page.hasShiny" v-model="shiny" :options="spriteOptions" :label="t('pokemon.spriteLabel')" size="sm" />
            </div>
            <button
              type="button"
              class="mt-2 inline-flex h-8 items-center gap-2 rounded-lg border px-3 font-display text-base uppercase tracking-[1px] transition-colors duration-(--dur-1) active:translate-y-px"
              :class="crying ? 'border-dex bg-dex/15 text-dexglow' : 'border-line-strong text-muted hover:border-dexglow hover:text-ink'"
              @click="playCry"
            ><Icon name="sound" />{{ t('pokemon.cry') }}</button>
          </div>

          <!-- identity + flavor -->
          <div class="min-w-0">
            <!-- the padding is the place of the big number -->
            <div class="lg:pr-68">
              <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h1 class="font-display text-[40px] leading-10 text-balance text-ink">{{ nameOf(page.row) }}</h1>
                <span v-if="sublineOf(page.row)" class="text-sm font-semibold text-ink">{{ sublineOf(page.row) }}</span>
                <span class="text-sm text-muted">{{ page.entry.genus.en }}</span>
              </div>
              <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <span class="flex gap-2"><TypeBadge v-for="ty in page.row.types" :key="ty" :type="ty" /></span>
                <span class="text-xs text-dim">
                  {{ t('pokemon.national') }} <span class="num text-muted">{{ dexNo(page.row.species) }}</span>
                  <template v-if="page.regional"> · {{ dexLabel(page.game, page.regional.dex, t) }} <span class="num text-muted">{{ dexNo(page.regional.number) }}</span></template>
                </span>
              </div>
            </div>

            <div class="mt-5">
              <!-- one switch for the whole page; the other games have theirs in the header -->
              <template v-if="page.v1">
                <p class="eyebrow mb-1.5">{{ t('pokemon.gameScope') }}</p>
                <GameTabs :game="game" :active="versionsWithData" class="mb-3" />
              </template>
              <p :data-game="flavor.from" class="max-w-xl border-l-2 border-game pl-4 text-sm leading-relaxed text-muted">
                {{ flavor.text }}
                <span v-if="flavor.from !== page.game" class="mt-1 block text-[11px] text-dim">
                  {{ t('pokemon.flavorFrom', { game: cartridge(flavor.from).name }) }}
                </span>
              </p>
            </div>

            <dl class="mt-5 flex flex-wrap gap-x-8 gap-y-3 text-sm">
              <!-- the data count in decimetres and hectograms -->
              <div><dt class="eyebrow">{{ t('pokemon.height') }}</dt><dd class="num mt-0.5 text-ink">{{ t('pokemon.metres', { n: num.format(page.entry.height / 10) }) }}</dd></div>
              <div><dt class="eyebrow">{{ t('pokemon.weight') }}</dt><dd class="num mt-0.5 text-ink">{{ t('pokemon.kilograms', { n: num.format(page.entry.weight / 10) }) }}</dd></div>
              <div v-if="abilities.length">
                <dt class="eyebrow">{{ t('pokemon.abilities', abilities.length) }}</dt>
                <dd class="mt-0.5 text-ink">{{ abilities.map((a) => a.name).join(' / ') }}</dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <!-- FORMS -->
      <section v-if="forms.length > 1" class="animate-fadeup rounded-2xl border border-line bg-surface-1 p-5" style="animation-delay: 40ms">
        <h2 class="eyebrow">{{ t('pokemon.sections.forms') }}</h2>
        <ul class="mt-3 flex flex-wrap gap-1.5">
          <li v-for="form in forms" :key="form.id">
            <RouterLink
              :to="pokemonPath(page.game, form)"
              :aria-current="form === page.row ? 'page' : null"
              class="inline-flex min-h-8 items-center rounded-lg border px-3 py-1 text-sm font-medium transition-colors duration-(--dur-1) active:translate-y-px"
              :class="form === page.row ? 'border-dex bg-dex/15 text-ink' : 'border-line-strong text-muted hover:border-dexglow hover:text-ink'"
            >{{ sublineOf(form) ?? nameOf(form) }}</RouterLink>
          </li>
        </ul>
      </section>

      <!-- STATS + MATCHUPS + ABILITIES -->
      <div class="grid gap-5 lg:grid-cols-2">
        <section class="animate-fadeup rounded-2xl border border-line bg-surface-1 p-5" style="animation-delay: 60ms">
          <h2 class="eyebrow">{{ t('pokemon.sections.stats') }}</h2>
          <div class="mt-4 space-y-2.5">
            <StatBar v-for="s in stats" :key="s.name" :label="t(`stats.${s.name}`)" :value="s.value" />
            <div class="flex items-center gap-3 border-t border-line pt-2.5">
              <span class="w-20 shrink-0 text-right text-xs font-semibold text-ink">{{ t('pokemon.total', { n: '' }) }}</span>
              <span class="num text-sm text-dexglow">{{ page.row.bst }}</span>
            </div>
          </div>
        </section>

        <div class="space-y-5">
          <section class="animate-fadeup rounded-2xl border border-line bg-surface-1 p-5" style="animation-delay: 100ms">
            <h2 class="eyebrow">{{ t('pokemon.sections.matchups') }}</h2>
            <div v-if="bucketRows.length" class="mt-4 grid grid-cols-[max-content_1fr] items-start gap-x-3 gap-y-2.5">
              <template v-for="row in bucketRows" :key="row.m">
                <span class="pt-0.5 text-right text-xs font-semibold uppercase tracking-wider" :class="MATCHUP_COLOR[row.kind]">
                  {{ t(`pokemon.matchups.${row.kind}`) }} ×{{ num.format(row.m) }}
                </span>
                <div class="flex flex-wrap gap-1">
                  <TypeBadge v-for="ty in row.types" :key="ty" :type="ty" size="sm" />
                </div>
              </template>
            </div>
            <p v-else class="mt-4 text-sm text-dim">{{ t('pokemon.matchups.neutral') }}</p>
          </section>

          <section v-if="abilities.length" class="animate-fadeup rounded-2xl border border-line bg-surface-1 p-5" style="animation-delay: 140ms">
            <h2 class="eyebrow">{{ t('pokemon.abilities', abilities.length) }}</h2>
            <ul class="mt-3 space-y-2.5">
              <li v-for="a in abilities" :key="a.slug" class="text-sm">
                <span class="font-semibold text-ink">{{ a.name }}</span>
                <span v-if="a.hidden" class="text-dim"> ({{ t('pokemon.hidden') }})</span>
                <span v-if="effects" class="text-muted"> — {{ effects[a.slug].short }}</span>
              </li>
            </ul>
          </section>
        </div>
      </div>

      <!-- EVOLUTION -->
      <section v-if="family" class="animate-fadeup rounded-2xl border border-line bg-surface-1 p-5" style="animation-delay: 160ms">
        <h2 class="eyebrow">{{ t('pokemon.sections.evolution') }}</h2>
        <EvolutionTree :node="family" :game="page.game" :species="page.row.species" />
      </section>

      <Gen3Sections v-if="page.v1" :entry="page.v1" :movedex="page.movedex" :locations="page.locations" :game="page.game" />

      <!-- with one stop it would only repeat the page -->
      <PokemonTimeline
        v-if="stops.length > 1"
        :stops="stops" :name="fullNameOf(page.row)" :entry="page.entry" :rows="rows" :ability-names="page.abilityNames"
      />
    </div>
  </div>
</template>
