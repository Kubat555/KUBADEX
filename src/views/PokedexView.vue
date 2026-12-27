<script setup>
import { ref, shallowRef, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import typeCharts from '../data/v2/type-charts.json'
import { loadDex, loadRows } from '../lib/api'
import { cartridge, rulesetOf } from '../lib/cartridges'
import { dexLabel, dexList, eraRows } from '../lib/gameDex'
import { nameOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { serializeQuery } from '../lib/queryState'
import { normalize, searchPokemon } from '../lib/search'
import { STAT_ORDER } from '../lib/utils'
import { useQueryState } from '../composables/useQueryState'
import { useWindowRows } from '../composables/useWindowRows'
import PokemonCard, { cardHeight } from '../components/PokemonCard.vue'
import PokeballSpinner from '../components/PokeballSpinner.vue'
import Chip from '../components/ui/Chip.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Icon from '../components/ui/Icon.vue'
import PageHeader from '../components/ui/PageHeader.vue'
import Sheet from '../components/ui/Sheet.vue'

// KeepAlive keeps one grid per game (`meta.perGame` of the route), so the game of an instance never changes.
const props = defineProps({ game: { type: String, required: true } })

const { t } = useI18n()
const router = useRouter()

// ---- what this game has ----
const { name: gameName, gen: gameGen, dexes, defaultDex, spriteSet } = cartridge(props.game)
const rules = rulesetOf(props.game)

const TYPES = typeCharts[rules.typeChart].types // 15, 17 or 18
const STATS = rules.stats === 'special5' ? ['hp', 'atk', 'def', 'special', 'spe'] : STAT_ORDER // the order of `row.stats`
const SORTS = ['id', 'name', 'bst', ...STATS]
// 'national' is everything in the game. In these games the regional dex is the same list, so there is nothing to choose.
const hasOneList = gameGen === 1 || ['letsgo-kanto', 'national'].includes(defaultDex)
const DEXES = hasOneList ? [defaultDex] : [...dexes, 'national']
const hasForms = gameGen >= 3 // Deoxys and Castform are the first Pokémon with several of them
const GENERATIONS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']

// ---- filters ----
// They live in the URL query (shareable, restored by Back); defaults are left out of it.
const POKEDEX_SCHEMA = {
  q: { kind: 'text', max: 40 },
  type: { kind: 'list', values: TYPES, max: 2, default: [] },
  dex: { kind: 'enum', values: DEXES, default: defaultDex },
  gen: { kind: 'enum', values: GENERATIONS.map((_, i) => String(i + 1)), default: '' }, // only in the list 'national'
  ...(hasForms && { forms: { kind: 'bool' } }),
  sort: { kind: 'enum', values: SORTS, default: 'id' },
}
const { state, set, reset } = useQueryState(POKEDEX_SCHEMA, {
  routeName: 'pokedex',
  game: props.game,
  sessionKey: `last-query:pokedex:${props.game}`,
})
const filters = computed(() => (state.value.dex === 'national' ? state.value : { ...state.value, gen: '' }))
const hasFilters = computed(() => Object.keys(serializeQuery(filters.value, POKEDEX_SCHEMA)).length > 0)

// The field keeps exactly what is typed (spaces included); the trimmed text filters at once and reaches the URL later.
const searchText = ref(filters.value.q)
watch(searchText, (text) => { if (text.trim() !== filters.value.q) set({ q: text }) })
watch(() => filters.value.q, (q) => { if (q !== searchText.value.trim()) searchText.value = q })

// two types at most: picking a third drops the oldest
function toggleType(type) {
  const types = filters.value.type
  set({ type: types.includes(type) ? types.filter((x) => x !== type) : [...types, type].slice(-2) })
}

// ---- data ----
const pokedex = shallowRef(null) // { dex, order, all, rows }: the dex on screen; the one before stays until the chosen one is loaded
const loading = ref(false)
const failed = ref(false) // an error screen with a retry, not an endless spinner

// a retry keeps the error screen (its button busy) until the answer comes; api.js never caches a failed request
async function load() {
  const { dex } = filters.value
  const isCurrent = () => dex === filters.value.dex // the last choice wins, whatever arrives first
  loading.value = true
  try {
    const [all, order] = await Promise.all([loadRows(), dex === 'national' ? null : loadDex(dex)])
    if (!isCurrent()) return
    pokedex.value = { dex, order, all, rows: eraRows(all, props.game) }
    failed.value = false
  } catch {
    if (!isCurrent()) return
    failed.value = true
    pokedex.value = null
  } finally {
    if (isCurrent()) loading.value = false
  }
}
watch(() => filters.value.dex, load, { immediate: true })

// ---- the list ----
const withForms = computed(() => filters.value.forms ?? false)
const cardsOf = (forms) => (pokedex.value ? dexList(pokedex.value.rows, props.game, pokedex.value.order, { forms }) : [])
const species = computed(() => cardsOf(false)) // one card for each
const cards = computed(() => (withForms.value ? cardsOf(true) : species.value))

// The generation of the species: the Alolan Rattata, the card of Rattata in Sun, belongs to #019 and Generation I.
const genOf = (row) => pokedex.value.all[row.species - 1].gen

// A typed name is looked for among all Pokémon and forms of the game, whatever dex is chosen; a number only in this dex.
const searchable = computed(() => (
  pokedex.value ? dexList(pokedex.value.rows, props.game, null, { forms: true }).map(({ row }) => row) : []
))
function search(q) {
  const numbers = new Map(cards.value.map(({ row, number }) => [row.species, number]))
  const ids = new Set(cards.value.map(({ row }) => row.id))
  const isHere = (row) => ids.has(row.id)
  const numberOf = (row) => (isHere(row) ? numbers.get(row.species) : null)
  return searchPokemon(searchable.value, q, { limit: Infinity, numberOf, isHere })
    .map((row) => ({ row, number: numbers.get(row.species) }))
}

const collator = new Intl.Collator('en')
function comparator(sort) {
  if (sort === 'name') return (a, b) => collator.compare(nameOf(a.row), nameOf(b.row))
  if (sort === 'bst') return (a, b) => b.row.bst - a.row.bst
  const i = STATS.indexOf(sort)
  return (a, b) => b.row.stats[i] - a.row.stats[i]
}

// A typed query ranks the matches (best first, typos allowed) and the chosen sort waits until the field is empty.
const isSearching = computed(() => normalize(filters.value.q) !== '')
const filtered = computed(() => {
  const { q, type, gen, sort } = filters.value
  const keep = ({ row }) => type.every((x) => row.types.includes(x)) && (!gen || genOf(row) === Number(gen))
  if (isSearching.value) return search(q).filter(keep)
  const list = cards.value.filter(keep)
  return sort === 'id' ? list : list.sort(comparator(sort))
})

function goRandom() {
  const { length } = species.value
  if (length) router.push(pokemonPath(props.game, species.value[Math.floor(Math.random() * length)].row))
}

// ---- the grid: only the rows in view ----
const rem = ref(16) // the font size of the page, measured by useWindowRows
const gapPx = computed(() => Math.round(0.75 * rem.value)) // between the rows, like `gap-x-3` between the columns
// The line for the form is there if any card before the filters needs it, so a filter does not change the height of the cards.
const hasSubline = computed(() => (
  isSearching.value ? searchable.value.some((row) => row.label) : cards.value.some(({ row }) => row.label)
))
const cardPx = computed(() => cardHeight(spriteSet, hasSubline.value, rem.value))
const rowPx = computed(() => cardPx.value + gapPx.value)

const box = ref(null)
const grid = ref(null)
const { cols, total, from, to } = useWindowRows(box, grid, { rem, count: () => filtered.value.length, rowHeight: () => rowPx.value })
const visible = computed(() => filtered.value.slice(from.value * cols.value, to.value * cols.value))

// ---- texts ----
const listName = (dex) => {
  if (dex !== 'national') return dexLabel(props.game, dex, t)
  return props.game === 'national' ? t('shelf.all') : t('pokedex.inGame')
}
// the size of the list without the filters
const subtitle = computed(() => (
  pokedex.value
    ? `${listName(pokedex.value.dex)} · ${t('pokedex.count', { n: species.value.length })}`
    : listName(filters.value.dex)
))
const genName = (gen) => t('shelf.generation', { n: GENERATIONS[gen - 1] })
const SORT_KEYS = { id: 'pokedex.sortId', name: 'pokedex.sortName', bst: 'stats.total' } // the base stats use `stats.<id>`
const sortLabel = (sort) => t(SORT_KEYS[sort] ?? `stats.${sort}`)
// type names as text: the `-ink` variant where the type colour itself is under 4.5:1 on the dark panel
const typeInk = (type) => `var(--color-type-${type}-ink, var(--color-type-${type}))`

const selects = computed(() => {
  const list = [{ key: 'sort', label: t('pokedex.sort'), options: SORTS.map((value) => ({ value, label: sortLabel(value) })) }]
  if (filters.value.dex === 'national') {
    const gens = pokedex.value ? [...new Set(species.value.map(({ row }) => genOf(row)))].sort() : []
    const options = gens.map((gen) => ({ value: String(gen), label: genName(gen) }))
    list.unshift({ key: 'gen', label: t('pokedex.gen'), options: [{ value: '', label: t('pokedex.genAny') }, ...options] })
  }
  if (DEXES.length > 1) {
    list.unshift({ key: 'dex', label: t('pokedex.dex'), options: DEXES.map((value) => ({ value, label: listName(value) })) })
  }
  return list
})
// a generation is chosen within everything in the game, so it goes with that list
const choose = (key, value) => set(key === 'dex' ? { dex: value, gen: '' } : { [key]: value })

// Everything set in the filter sheet (the search field stays in view), as removable chips under the search row
// on a phone; their number is on the button that opens the sheet.
const activeFilters = computed(() => {
  const { type, dex, gen, sort } = filters.value
  const chip = (key, label, off) => ({ key, label, color: 'var(--color-dexglow)', remove: () => set(off) })
  const list = type.map((x) => ({ key: `type-${x}`, label: t(`types.${x}`), color: `var(--color-type-${x})`, remove: () => toggleType(x) }))
  if (dex !== defaultDex) list.push(chip('dex', listName(dex), { dex: defaultDex, gen: '' }))
  if (gen) list.push(chip('gen', genName(gen), { gen: '' }))
  if (withForms.value) list.push(chip('forms', t('pokedex.forms'), { forms: false }))
  if (sort !== 'id') list.push(chip('sort', t('pokedex.sortChip', { name: sortLabel(sort) }), { sort: 'id' }))
  return list
})

const sheetOpen = ref(false) // the filter sheet on a phone; wider screens show the filters in place
</script>

<template>
  <div>
    <PageHeader :title="gameName" :data-game="game" class="[&_h1]:text-game-ink">{{ subtitle }}</PageHeader>

    <!-- filters: a panel on wider screens; on a phone the search row, a sheet with the rest and the active filters -->
    <section
      :aria-label="t('pokedex.filters')"
      class="animate-fadeup mb-4 sm:mb-6 sm:rounded-2xl sm:border sm:border-line sm:bg-surface-1 sm:p-4"
      style="animation-delay: 60ms"
    >
      <div class="flex flex-wrap items-center gap-x-3 gap-y-2 sm:gap-y-3">
        <div class="flex w-full gap-2 sm:contents">
          <input
            v-model="searchText"
            type="search"
            maxlength="40"
            :aria-label="t('pokedex.search')"
            :placeholder="t('pokedex.searchPlaceholder')"
            class="h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-surface-1 px-3 text-base text-ink placeholder:text-dim focus:border-lens sm:w-56 sm:flex-none sm:text-sm"
          />
          <button
            type="button"
            :title="t('pokedex.randomHint')"
            class="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-line-strong font-display text-base uppercase tracking-[1px] text-muted transition-colors duration-(--dur-1) hover:border-dexglow hover:text-ink active:translate-y-px sm:px-3"
            @click="goRandom"
          >
            <Icon name="dice" /><span class="sr-only sm:not-sr-only">{{ t('pokedex.random') }}</span>
          </button>
          <!-- no letter-spacing (unlike the other display-font buttons): with 1px per letter this phone-only button
               leaves the search field too narrow for the whole EN placeholder at 375px -->
          <button
            type="button"
            aria-haspopup="dialog"
            :aria-expanded="sheetOpen"
            class="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-line-strong px-3 font-display text-base uppercase text-ink transition-colors duration-(--dur-1) active:translate-y-px sm:hidden"
            @click="sheetOpen = true"
          >
            <Icon name="filter" />{{ t('pokedex.filters') }}
            <span v-if="activeFilters.length" class="num grid h-5 min-w-5 place-items-center rounded bg-dexglow px-1 text-xs text-bg">{{ activeFilters.length }}</span>
          </button>
        </div>

        <!-- wider screens: `contents` lays the controls into this row and the chip rows under it -->
        <Sheet :open="sheetOpen" :title="t('pokedex.filters')" :close-label="t('common.close')" class="contents" @close="sheetOpen = false">
          <div class="flex flex-col gap-5 pb-2 sm:contents">
            <label v-for="{ key, label, options } in selects" :key="key" class="flex flex-col gap-2 sm:flex-row sm:items-center">
              <span class="eyebrow">{{ label }}</span>
              <span class="relative">
                <select
                  :value="filters[key]"
                  class="h-10 w-full appearance-none rounded-lg border border-line-strong bg-surface-1 pr-9 pl-3 text-base text-ink focus:border-lens sm:w-auto sm:text-sm"
                  @change="choose(key, $event.target.value)"
                >
                  <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
                </select>
                <Icon name="chevron-down" class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted" />
              </span>
            </label>

            <Chip v-if="hasForms" :pressed="withForms" class="self-start sm:self-auto" @click="set({ forms: !withForms })">{{ t('pokedex.forms') }}</Chip>

            <fieldset class="min-w-0 sm:order-1 sm:basis-full">
              <legend class="eyebrow mb-2 sm:sr-only">{{ t('pokedex.type') }}</legend>
              <div class="flex flex-wrap gap-1.5">
                <!-- pressed: the label turns `ink`, the type colours are under 4.5:1 on their own 24% tint -->
                <Chip
                  v-for="type in TYPES"
                  :key="type"
                  :pressed="filters.type.includes(type)"
                  :color="`var(--color-type-${type})`"
                  :style="filters.type.includes(type) ? null : { color: typeInk(type) }"
                  @click="toggleType(type)"
                >{{ t(`types.${type}`) }}</Chip>
              </div>
            </fieldset>
          </div>
        </Sheet>

        <!-- Under the types on wider screens: it comes and goes with the filters, and must not move them under the pointer.
             Without filters it takes no place there, but stays in the page, or its first number would not be read out. -->
        <div class="flex w-full flex-wrap items-center gap-2 sm:order-2 sm:gap-3" :class="{ 'sm:sr-only': !hasFilters }">
          <button
            v-for="f in activeFilters"
            :key="f.key"
            type="button"
            :aria-label="t('pokedex.removeFilter', { name: f.label })"
            class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-(--chip) bg-[color-mix(in_srgb,var(--chip)_24%,transparent)] pr-1.5 pl-2.5 font-display text-base leading-none uppercase whitespace-nowrap text-ink active:translate-y-px sm:hidden"
            :style="{ '--chip': f.color }"
            @click="f.remove()"
          >
            {{ f.label }}<Icon name="close" />
          </button>
          <button
            v-if="hasFilters"
            type="button"
            class="h-8 text-sm text-muted underline decoration-line2 transition-colors duration-(--dur-1) hover:text-ink"
            @click="reset"
          >{{ t('common.reset') }}</button>
          <!-- without filters the number is in the header of the page -->
          <span role="status" class="num ml-auto text-xs text-muted sm:ml-0">{{ pokedex && hasFilters ? t('pokedex.found', filtered.length) : '' }}</span>
        </div>
      </div>
    </section>

    <!-- grid -->
    <EmptyState v-if="failed" :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')">
      <template #actions>
        <button
          type="button"
          :disabled="loading"
          :aria-busy="loading"
          class="inline-flex h-10 items-center rounded-lg border border-line-strong bg-surface-2 px-4 font-display text-base uppercase tracking-[1px] text-ink transition-colors duration-(--dur-1) hover:border-dexglow active:translate-y-px disabled:opacity-60"
          @click="load"
        >{{ t('common.retry') }}</button>
      </template>
    </EmptyState>
    <PokeballSpinner v-else-if="!pokedex" />
    <EmptyState v-else-if="!filtered.length" :title="t('pokedex.empty')" :hint="t('pokedex.emptyHint')">
      <template #actions>
        <button
          type="button"
          class="h-10 rounded-lg border border-line-strong px-4 font-display text-base uppercase tracking-[1px] text-ink transition-colors duration-(--dur-1) hover:border-dexglow active:translate-y-px"
          @click="reset"
        >{{ t('pokedex.resetFilters') }}</button>
      </template>
    </EmptyState>
    <div v-else ref="box" :style="{ height: `${total * rowPx - gapPx}px` }">
      <div
        ref="grid"
        class="grid grid-cols-2 gap-x-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6"
        :style="{ gridAutoRows: `${cardPx}px`, rowGap: `${gapPx}px`, transform: `translateY(${from * rowPx}px)` }"
      >
        <PokemonCard
          v-for="{ row, number } in visible"
          :key="row.id"
          :pokemon="row"
          :number="number"
          :game="game"
          :has-subline="hasSubline"
        />
      </div>
    </div>
  </div>
</template>
