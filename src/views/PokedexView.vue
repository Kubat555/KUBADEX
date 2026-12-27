<script setup>
import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import porygon from '../assets/shell/porygon2.webp'
import snorlax from '../assets/shell/snorlax.webp'
import games from '../data/v2/games.json'
import typeCharts from '../data/v2/type-charts.json'
import { loadDex, loadRows } from '../lib/api'
import { cartridge, rulesetOf } from '../lib/cartridges'
import { HERO } from '../lib/covers'
import { dexLabel, dexList, eraRows } from '../lib/gameDex'
import { nameOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { serializeQuery } from '../lib/queryState'
import { normalize, searchPokemon } from '../lib/search'
import { spriteSlot } from '../lib/spriteSets'
import { STAT_ORDER } from '../lib/utils'
import { useQueryState } from '../composables/useQueryState'
import { useWindowRows } from '../composables/useWindowRows'
import PokemonCard, { cardHeight } from '../components/PokemonCard.vue'
import Band from '../components/ui/Band.vue'
import Btn from '../components/ui/Btn.vue'
import Chip from '../components/ui/Chip.vue'
import Choice from '../components/ui/Choice.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Icon from '../components/ui/Icon.vue'
import SearchField from '../components/ui/SearchField.vue'
import Segmented from '../components/ui/Segmented.vue'
import Sheet from '../components/ui/Sheet.vue'
import Skeleton from '../components/ui/Skeleton.vue'
import TypeRow from '../components/ui/TypeRow.vue'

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

// ---- the Pokémon in the band ----
// It stands beside the title and the lead at every width, never under them. The artworks differ: a wide figure has much empty
// space above it and goes up, and one that would lose its face at the edge of a phone is smaller there, but whole.
const hero = HERO[props.game]
const isLow = [
  'charizard', 'groudon', 'groudon-primal', 'kyogre', 'kyogre-primal', 'kyurem-black', 'kyurem-white', 'lugia', 'necrozma-dawn',
  'rayquaza', 'venusaur',
].includes(hero)
const isWhole = [
  'arceus', 'blastoise', 'charizard', 'dialga', 'eevee-starter', 'groudon', 'groudon-primal', 'ho-oh', 'koraidon', 'kyurem-black',
  'lunala', 'mew', 'miraidon', 'pikachu-starter', 'reshiram', 'solgaleo', 'venusaur', 'xerneas', 'yveltal', 'zacian-crowned',
  'zekrom',
].includes(hero)
const ART = `art-pokedex ${isLow ? 'is-low' : ''} ${isWhole ? 'is-whole' : ''}`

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
const cols = ref(1) // both are measured by useWindowRows
const rem = ref(16) // the font size of the page
const isCompact = computed(() => cols.value === 2) // the smaller cards of a phone
const gapPx = computed(() => Math.round((isCompact.value ? 0.625 : 0.875) * rem.value)) // between the rows, like `gap-x` between the columns
// The line for the form is there only in the lists with forms. It is there if any card before the filters needs it, so a
// filter does not change the height of the cards.
const hasSubline = computed(() => {
  if (isSearching.value) return searchable.value.some((row) => row.label)
  return withForms.value && cards.value.some(({ row }) => row.label)
})
const cardPx = computed(() => cardHeight(spriteSet, hasSubline.value, rem.value, isCompact.value))
const rowPx = computed(() => cardPx.value + gapPx.value)

const box = ref(null)
const grid = ref(null)
const { total, from, to } = useWindowRows(box, grid, { cols, rem, count: () => filtered.value.length, rowHeight: () => rowPx.value })
const visible = computed(() => filtered.value.slice(from.value * cols.value, to.value * cols.value))

const COLUMNS = 'grid grid-cols-2 gap-x-2.5 sm:grid-cols-3 sm:gap-x-3.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 min-[90rem]:grid-cols-7'
const slotPx = computed(() => `${spriteSlot(spriteSet).height}px`) // for the empty cards while the list loads

// ---- the width of the window ----
// `change` of a media query comes after `resize`. The grid measures itself on `resize` to keep the Pokémon at the top of the
// window there, and by then the page above it must have its new height: this listener is older, so it is called first.
// `change` is for another font size in the browser, which is no `resize`.
function useMedia(query) {
  const media = window.matchMedia(query)
  const matches = ref(media.matches)
  const update = () => { matches.value = media.matches }
  window.addEventListener('resize', update)
  media.addEventListener('change', update)
  onScopeDispose(() => {
    window.removeEventListener('resize', update)
    media.removeEventListener('change', update)
  })
  return matches
}
const isPhone = useMedia('(max-width: 639px)') // as in Sheet: the filters are in a sheet there, on wider screens in place
const isNarrow = useMedia('(max-width: 47.99rem)') // below `md` the row of the filters is full with the generation in it
const isWide = useMedia('(min-width: 90rem)') // the tabs of the lists have room for the numbers

const sheetOpen = ref(false)
watch(isPhone, () => { sheetOpen.value = false })

// ---- texts ----
const listName = (dex) => (dex === 'national' ? t('pokedex.inGame') : dexLabel(props.game, dex, t))
// How many Pokémon a list has without the filters. The data of the site know it for the regional ones before anything loads.
const inGame = computed(() => (pokedex.value ? new Set(pokedex.value.rows.map(({ species: id }) => id)).size : null))
const sizeOf = (dex) => (
  dex === 'national' && props.game !== 'national' ? inGame.value : games.dexes.find(({ slug }) => slug === dex).size
)
const lead = computed(() => {
  const { dex } = filters.value
  const size = sizeOf(dex)
  const n = size ?? 100
  const text = props.game === 'national'
    ? t('pokedex.leadNational', { n })
    : dex === 'national'
      ? t('pokedex.leadAll', { n, game: gameName })
      : t('pokedex.lead', { n, dex: listName(dex).replaceAll(' ', '\u00a0') }) // no line break inside of "Crown Tundra"
  return { text, isMissing: size === null }
})
const dexOptions = computed(() => DEXES.map((dex) => {
  const n = isWide.value ? sizeOf(dex) : null
  return { value: dex, label: n === null ? listName(dex) : t('pokedex.dexOption', { dex: listName(dex), n }) }
}))
// a generation is chosen within everything in the game, so it goes with that list
const chooseDex = (dex) => set({ dex, gen: '' })

const SORT_KEYS = { id: 'pokedex.sortId', name: 'pokedex.sortName', bst: 'stats.total' } // the base stats use `stats.<id>`
const sortLabel = (sort) => t(SORT_KEYS[sort] ?? `stats.${sort}`)
const sortOptions = computed(() => SORTS.map((value) => ({ value, label: sortLabel(value) })))

const genName = (gen) => t('shelf.generation', { n: GENERATIONS[gen - 1] })
const hasGens = computed(() => filters.value.dex === 'national') // the only list with a filter by generation
// The lists of Generations I and II have only Sort. A row of its own would be empty but for one button, so there search, Sort,
// "found", Reset and Random share one row from 640px.
const isShort = computed(() => !isPhone.value && !hasForms && !hasGens.value)
const gens = computed(() => (hasGens.value && pokedex.value ? [...new Set(species.value.map(({ row }) => genOf(row)))].sort() : []))
// `label`: the whole name in the list of the system, only the numeral in the row of buttons on a phone
const genOptions = (label) => [
  { value: '', label: t('pokedex.genAny') },
  ...gens.value.map((gen) => ({ value: String(gen), label: label(gen) })),
]
const formsOptions = computed(() => [{ value: false, label: t('pokedex.formsHide') }, { value: true, label: t('pokedex.formsShow') }])

// Everything set in the filter sheet (the search field stays in view), as removable chips under the search row
// on a phone; their number is on the button that opens the sheet. The order has none while it waits for an empty field.
const activeFilters = computed(() => {
  const { type, dex, gen, sort } = filters.value
  const chip = (key, label, off) => ({ key, label, color: null, remove: () => set(off) })
  const list = type.map((x) => ({ key: `type-${x}`, label: t(`types.${x}`), color: `var(--color-type-${x})`, remove: () => toggleType(x) }))
  if (dex !== defaultDex) list.push(chip('dex', listName(dex), { dex: defaultDex, gen: '' }))
  if (gen) list.push(chip('gen', genName(gen), { gen: '' }))
  if (withForms.value) list.push(chip('forms', t('pokedex.formsTitle'), { forms: false }))
  if (sort !== 'id' && !isSearching.value) list.push(chip('sort', t('pokedex.sortChip', { name: sortLabel(sort) }), { sort: 'id' }))
  return list
})
</script>

<template>
  <div>
    <Band :title="t('nav.pokedex')" :art="hero" :art-class="ART">
      <!-- Two lines high on a phone, also with a short text; it keeps its place until the number of all in the game is known. -->
      <span class="lead block text-balance max-sm:min-h-[2.9em] max-sm:w-[min(16.75rem,calc(100vw-2rem))] sm:max-md:max-w-80" :class="{ invisible: lead.isMissing }">{{ lead.text }}</span>
      <template v-if="DEXES.length > 1 && !isPhone" #below>
        <Segmented
          :model-value="filters.dex"
          :options="dexOptions"
          :label="t('nav.pokedex')"
          class="max-lg:max-w-[calc(100%-15rem)] lg:max-w-[calc(100%-22rem)] xl:max-w-[calc(100%-26rem)] min-[90rem]:max-w-none"
          @update:model-value="chooseDex"
        />
      </template>
    </Band>

    <div class="wrap pt-4.5 pb-10 sm:pt-6.5 sm:pb-18">
      <section :aria-label="t('pokedex.filters')" class="mb-4 flex flex-col gap-3 sm:mb-5.5">
        <!-- A phone: the search and two buttons, under them the active filters. From 640px two rows, and one as soon as all fit:
             at once in the lists that have only Sort. -->
        <div
          class="flex flex-wrap items-center gap-2 sm:gap-2.5"
          :class="isShort ? 'sm:flex-nowrap' : ['sm:grid sm:grid-cols-[minmax(0,1fr)_auto]', hasGens ? 'xl:flex' : 'lg:flex']"
        >
          <SearchField
            v-model="searchText"
            maxlength="40"
            :label="t('pokedex.search')"
            :placeholder="t('pokedex.searchPlaceholder')"
            class="flex-1 max-sm:min-w-40 max-sm:[&_input]:pr-1.5 max-sm:[&_input]:pl-9.5 max-sm:[&_input]:placeholder:text-[0.9375rem] lg:flex-[0_1_18rem] min-[90rem]:basis-85"
            :class="{ 'sm:flex-[0_1_15rem]': isShort }"
          />
          <template v-if="isPhone">
            <button
              type="button"
              :title="t('pokedex.randomHint')"
              :aria-label="t('pokedex.random')"
              class="press inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-control"
              @click="goRandom"
            ><Icon name="dice" /></button>
            <button
              type="button"
              aria-haspopup="dialog"
              :aria-expanded="sheetOpen"
              class="press relative flex h-12 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-control px-3.5 text-[0.9375rem] font-bold"
              @click="sheetOpen = true"
            >
              <Icon name="filter" :size="18" /><span class="max-[374px]:sr-only">{{ t('pokedex.filters') }}</span>
              <span v-if="activeFilters.length" class="num absolute -top-1.5 -right-1.5 flex h-5.5 min-w-5.5 items-center justify-center rounded-md bg-accent px-1 text-sm leading-none text-on-light">{{ activeFilters.length }}</span>
            </button>
          </template>

          <!-- "46 found" and Reset are at the end of a row that is there anyway: nothing moves when they come and go. On a phone
               the row takes no place without filters, but stays in the page, or its first number would not be read out. -->
          <div
            class="flex flex-wrap items-center gap-2 max-sm:basis-full sm:col-span-full sm:gap-2.5"
            :class="[isShort ? 'sm:contents' : hasGens ? 'xl:contents' : 'lg:contents', isPhone ? { 'sr-only': !hasFilters } : 'order-1']"
          >
            <template v-if="isPhone">
              <!-- 36px high, but a finger has 44 -->
              <button
                v-for="{ key, label, color, remove } in activeFilters"
                :key="key"
                type="button"
                :aria-label="t('pokedex.removeFilter', { name: label })"
                class="press relative inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg pr-2 pl-3 text-[0.9375rem] font-semibold whitespace-nowrap after:absolute after:inset-x-0 after:-inset-y-1"
                :style="{ backgroundColor: color ?? 'var(--control)' }"
                @click="remove"
              >{{ label }}<Icon name="close" :size="16" /></button>
            </template>
            <template v-else>
              <Choice :model-value="filters.sort" :options="sortOptions" :label="t('pokedex.sort')" :class="{ 'max-md:*:first:sr-only': hasGens || isShort }" @update:model-value="(sort) => set({ sort })" />
              <Choice
                v-if="hasGens"
                :model-value="filters.gen"
                :options="genOptions(genName)"
                :label="t('pokedex.gen')"
                class="*:first:sr-only"
                @update:model-value="(gen) => set({ gen })"
              />
              <Chip v-if="hasForms" :pressed="withForms" @click="set({ forms: !withForms })">{{ t(hasGens && isNarrow ? 'pokedex.formsTitle' : 'pokedex.forms') }}</Chip>
            </template>
            <div class="flex items-center gap-2 max-sm:min-w-37 max-sm:flex-1 max-sm:justify-between sm:ml-auto sm:gap-2.5">
              <button
                v-if="hasFilters"
                type="button"
                :class="{ 'max-sm:-ml-3': !activeFilters.length }"
                class="reset press relative h-9 shrink-0 cursor-pointer rounded-lg px-3 text-[0.9375rem] font-bold"
                @click="reset"
              >{{ t('common.reset') }}</button>
              <span role="status" class="font-semibold whitespace-nowrap text-soft max-sm:text-[0.9375rem]">{{ pokedex && hasFilters ? t('pokedex.found', filtered.length) : '' }}</span>
            </div>
          </div>

          <button
            v-if="!isPhone"
            type="button"
            :title="t('pokedex.randomHint')"
            class="press inline-flex h-12 shrink-0 cursor-pointer items-center gap-2.25 rounded-lg bg-control px-4 text-base font-semibold whitespace-nowrap"
            @click="goRandom"
          ><Icon name="dice" /><span :class="{ 'max-md:sr-only': isShort }">{{ t('pokedex.random') }}</span></button>
        </div>

        <TypeRow v-if="!isPhone" :types="TYPES" :chosen="filters.type" :label="t('pokedex.type')" @toggle="toggleType" />
        <Sheet v-else full :open="sheetOpen" :title="t('pokedex.filters')" :close-label="t('common.close')" @close="sheetOpen = false">
          <div class="flex flex-col gap-7 pb-3 [&>div]:flex [&>div]:flex-col [&>div]:gap-3 [&_p]:font-display [&_p]:text-[2.125rem]">
            <div v-if="DEXES.length > 1">
              <p aria-hidden="true">{{ t('nav.pokedex') }}</p>
              <Segmented :model-value="filters.dex" :options="dexOptions" :label="t('nav.pokedex')" class="w-full" @update:model-value="chooseDex" />
            </div>
            <div>
              <p aria-hidden="true">{{ t('pokedex.typeTitle') }}</p>
              <TypeRow :types="TYPES" :chosen="filters.type" :label="t('pokedex.type')" @toggle="toggleType" />
            </div>
            <div>
              <p aria-hidden="true">{{ t('pokedex.sortTitle') }}</p>
              <Segmented :model-value="filters.sort" :options="sortOptions" :label="t('pokedex.sortTitle')" class="w-full" @update:model-value="(sort) => set({ sort })" />
            </div>
            <div v-if="hasGens">
              <p aria-hidden="true">{{ t('pokedex.gen') }}</p>
              <Segmented
                :model-value="filters.gen"
                :options="genOptions((gen) => GENERATIONS[gen - 1])"
                :label="t('pokedex.gen')"
                class="w-full *:min-w-11"
                @update:model-value="(gen) => set({ gen })"
              />
            </div>
            <div v-if="hasForms">
              <p aria-hidden="true">{{ t('pokedex.formsTitle') }}</p>
              <Segmented :model-value="withForms" :options="formsOptions" :label="t('pokedex.formsTitle')" class="w-full" @update:model-value="(forms) => set({ forms })" />
            </div>
          </div>
          <template #footer>
            <div class="flex gap-2.5 border-t-2 border-line bg-panel px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Btn primary class="flex-1" @click="sheetOpen = false">{{ t('pokedex.show', { n: filtered.length }) }}</Btn>
              <Btn @click="reset">{{ t('common.reset') }}</Btn>
            </div>
          </template>
        </Sheet>
      </section>

      <!-- grid -->
      <EmptyState v-if="failed" :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')" class="on-panel rounded-[10px]">
        <template #picture><img :src="porygon" alt="" width="128" height="128" class="pixelated" /></template>
        <template #actions><Btn primary :disabled="loading" :aria-busy="loading" @click="load">{{ t('common.retry') }}</Btn></template>
      </EmptyState>
      <!-- the cards to come, empty; the first screen of a phone and of a wide window -->
      <div v-else-if="!pokedex" aria-busy="true" :class="COLUMNS" class="gap-y-2.5 sm:gap-y-3.5" :style="{ '--slot': slotPx }">
        <p class="sr-only">{{ t('common.loading') }}</p>
        <Skeleton v-for="i in 28" :key="i" h="auto" :rounded="8" class="min-h-[calc(var(--slot)+6.125rem)] sm:min-h-[calc(var(--slot)+7.5rem)]" />
      </div>
      <EmptyState v-else-if="!filtered.length" :title="t('pokedex.empty')" :hint="t('pokedex.emptyHint')" class="on-panel rounded-[10px]">
        <template #picture><img :src="snorlax" alt="" width="128" height="128" class="pixelated" /></template>
        <template #actions><Btn primary @click="reset">{{ t('pokedex.resetFilters') }}</Btn></template>
      </EmptyState>
      <div v-else ref="box" :style="{ height: `${total * rowPx - gapPx}px` }">
        <div
          ref="grid"
          :class="COLUMNS"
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
  </div>
</template>

<style>
/* The place of the picture in the band, counted from the edges of the `wrap`. */
.art-pokedex {
  left: max(17.25rem, 100% - 11rem); width: 12.25rem;
  @media (width < 40rem) { top: 1.5rem; }
  @media (width >= 40rem) { top: 0.75rem; right: 0.5rem; left: auto; width: 17rem; }
  @media (width >= 64rem) { top: -0.25rem; right: 2rem; width: 22rem; }
  @media (width >= 80rem) { top: -0.5rem; right: 4rem; width: 25rem; }
  @media (width >= 90rem) { top: -1rem; right: 1.75rem; width: 29.5rem; }
}
.art-pokedex.is-whole {
  @media (width < 40rem) { top: 5.25rem; right: 0; left: auto; width: min(9.5rem, 100% - 15.25rem); }
}
/* with the empty space above it under the title */
.art-pokedex.is-whole.is-low {
  @media (22.5rem <= width < 40rem) { top: 4rem; }
}
/* On the narrowest phones nothing fits beside the title: every figure stands under it, small and whole. */
.art-pokedex, .art-pokedex.is-whole {
  @media (width < 22.5rem) { top: 5.25rem; right: 0; left: auto; width: 6.25rem; }
}
.art-pokedex.is-low {
  @media (width >= 40rem) { top: -1rem; }
  @media (width >= 64rem) { top: -2.5rem; }
  @media (width >= 80rem) { top: -3rem; }
  @media (width >= 90rem) { top: -3.5rem; }
}
</style>

<style scoped>
/* beside the figure, not over it; 15.1rem has room for every "151 Pokémon of Mountain Kalos," */
@media (width < 22.5rem) { .lead { width: calc(100vw - 7.25rem); } }
@media (22.5rem <= width < 25rem) { .lead { width: 15.1rem; } }
/* a word on a phone, with a place to press larger than itself; a button on wider screens */
@media (width < 40rem) {
  .reset { text-decoration: underline; text-underline-offset: 4px; }
  .reset::after { content: ''; position: absolute; inset: -0.25rem 0; }
}
@media (width >= 40rem) {
  .reset { order: 1; height: 3rem; padding-inline: 1rem; background: var(--control); font-size: 1rem; line-height: 1.5; }
}
@media (40rem <= width < 48rem) { .reset { padding-inline: 0.75rem; } }
</style>
