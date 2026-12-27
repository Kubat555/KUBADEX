<script setup>
import { ref, shallowRef, computed, watch, onActivated } from 'vue'
import { useI18n } from 'vue-i18n'
import { loadMoves, loadLearners, loadRows } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { speciesCards } from '../lib/speciesCards'
import { TYPES } from '../lib/typeChart'
import { lineEm } from '../lib/titleSize'
import { GAMES } from '../data/games'
import { useMedia } from '../composables/useMedia'
import { useQueryState } from '../composables/useQueryState'
import { CLASS_STYLE } from '../lib/moveClass'
import GameCovers from '../components/GameCovers.vue'
import MoveDetail from '../components/MoveDetail.vue'
import Band from '../components/ui/Band.vue'
import Btn from '../components/ui/Btn.vue'
import Chip from '../components/ui/Chip.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Icon from '../components/ui/Icon.vue'
import SearchField from '../components/ui/SearchField.vue'
import Segmented from '../components/ui/Segmented.vue'
import Sheet from '../components/ui/Sheet.vue'
import Skeleton from '../components/ui/Skeleton.vue'
import TypeRow from '../components/ui/TypeRow.vue'
import porygon from '../assets/shell/porygon2.webp'
import snorlax from '../assets/shell/snorlax.webp'

const props = defineProps({ game: { type: String, required: true } })

const { t, locale } = useI18n()
const vg = computed(() => GAMES[props.game].vg)

const movedex = shallowRef(null)
const learners = shallowRef(null)
const pokemon = shallowRef(null) // loadRows()
const loading = ref(false)
const failed = ref(false) // the data could not be loaded: an error screen with a retry, not an endless skeleton

// a retry keeps the error screen (its button busy) until the answer comes; api.js never caches a failed request
async function load() {
  const wanted = vg.value
  loading.value = true
  try {
    const [m, l, rows] = await Promise.all([loadMoves(wanted), loadLearners(wanted), loadRows()])
    if (wanted !== vg.value) return
    movedex.value = m
    learners.value = l
    pokemon.value = rows
    failed.value = false
  } catch {
    if (wanted === vg.value) failed.value = true
  } finally {
    if (wanted === vg.value) loading.value = false
  }
}
// The moves and learners of the game before stay on screen until those of another version group are there.
watch(vg, load, { immediate: true })

// Filters and the selected move live in the URL query (shareable, restored by Back); defaults are left out of it.
const CLASSES = Object.keys(CLASS_STYLE)
const MOVEDEX_SCHEMA = {
  q: { kind: 'text', max: 40 },
  type: { kind: 'enum', values: TYPES, default: null },
  class: { kind: 'enum', values: CLASSES, default: null },
  tm: { kind: 'bool' },
  move: { kind: 'text', max: 40 }, // the selected move
}
const { state: filters, set } = useQueryState(MOVEDEX_SCHEMA, { routeName: 'moves' })

// The field keeps exactly what is typed (spaces included); the trimmed text filters at once and reaches the URL later.
const searchText = ref(filters.value.q)
watch(searchText, (text) => { if (text.trim() !== filters.value.q) set({ q: text }) })
watch(() => filters.value.q, (q) => { if (q !== searchText.value.trim()) searchText.value = q })

const toggleType = (type) => set({ type: filters.value.type === type ? null : type })

// a click, not typing: the move goes to the URL at once, so Back from one of its learners finds it selected
const toggleMove = (name) => set({ move: filters.value.move === name ? '' : name }, { immediate: true })

// the filters only: the selected move stays
const resetFilters = () => set({ q: '', type: null, class: null, tm: false })

// ---- phone ----
// The same width as in Sheet.vue. That is why the breakpoints of the lists here are in px too: those of Tailwind are in rem and
// move with the font size of the browser, and then the move would stand under all 353 rows.
const isPhone = useMedia('(max-width: 639px)')
const filtersOpen = ref(false) // the sheet with the filters; wider screens show them in place

// Everything set in that sheet, as switches above the list that take a filter away.
const activeFilters = computed(() => {
  const { type, class: moveClass, tm } = filters.value
  return [
    tm && { key: 'tm', label: t('moves.tmOnly'), off: { tm: false } },
    moveClass && { key: 'class', label: t(CLASS_STYLE[moveClass].key), off: { class: null } },
    type && { key: 'type', label: t(`types.${type}`), off: { type: null } },
  ].filter(Boolean)
})

// The sheet of a move is open while a move is in the URL, and closing it takes the move out.
// It also closes when the screen grows past phone width: then the move stays, beside the list.
const onSheetClose = () => { if (isPhone.value) set({ move: '' }, { immediate: true }) }

// ---- the list ----
const classOptions = computed(() => [
  { value: null, label: t('moves.classAll') },
  ...CLASSES.map((value) => ({ value, label: t(CLASS_STYLE[value].key) })),
])

const all = computed(() =>
  Object.entries(movedex.value ?? {})
    .map(([name, m]) => ({ name, ...m }))
    .sort((a, b) => a.label.localeCompare(b.label, 'en')),
)
const rows = computed(() => {
  const { q: text, type, class: moveClass, tm: tmOnly } = filters.value
  const q = text.toLowerCase()
  const found = all.value.filter((m) =>
    (!q || m.name.includes(q) || m.label.toLowerCase().includes(q)) &&
    (!type || m.type === type) &&
    (!moveClass || m.class === moveClass) &&
    (!tmOnly || m.machine),
  )
  return tmOnly ? found.sort(byMachine) : found
})
const isEmpty = computed(() => Boolean(movedex.value) && !rows.value.length)

// TM01 … TM50, then the HMs
const byMachine = (a, b) =>
  b.machine.startsWith('TM') - a.machine.startsWith('TM') || a.machine.localeCompare(b.machine)

// ---- the move ----
// the selected move only when it is a real one: the URL is not trusted
const selected = computed(() => (movedex.value && Object.hasOwn(movedex.value, filters.value.move) ? filters.value.move : null))

// Beside the list there is always a move: without a selected one the first of the list, which is neither in the URL nor
// yellow in the list. On a phone the sheet slides away with the move that was in it.
const shown = shallowRef(null)
watch([selected, () => rows.value[0]?.name, isPhone], ([chosen, first, phone]) => {
  if (chosen) shown.value = chosen
  else if (!phone && first) shown.value = first
}, { immediate: true })

// learn methods in display order; the only `other` one of Gen 3 is that of Pichu, Volt Tackle
const METHODS = ['level', 'machine', 'tutor', 'egg', 'other']

// One learner per species: the form of its card in the game (Deoxys, Castform).
const cardOf = computed(() => new Map(speciesCards(pokemon.value ?? [], props.game).map((row) => [row.id, row])))

const detail = computed(() => {
  const move = movedex.value?.[shown.value]
  if (!move) return null
  const groups = METHODS.map((id) => ({
    id,
    mons: (learners.value[shown.value]?.[id] ?? [])
      .filter((learner) => cardOf.value.has(learner.id))
      .map((learner) => ({ ...learner, row: cardOf.value.get(learner.id) }))
      .sort((a, b) => (id === 'level' ? a.levels[0] - b.levels[0] : 0) || a.row.species - b.row.species),
  })).filter((group) => group.mons.length)
  // a Pokémon that learns the move several ways is one learner
  const total = new Set(groups.flatMap(({ mons }) => mons.map((mon) => mon.id))).size
  return { move, groups, total }
})

// Beside the list the move scrolls in a box of its own. KeepAlive detaches the page while another one is shown, and a
// detached element loses its scroll offset, so the offset is tracked while scrolling (onDeactivated runs after the detach,
// too late to read it) and put back on return; another move starts at the top.
const detailEl = ref(null)
let detailScroll = 0
const onDetailScroll = (e) => (detailScroll = e.target.scrollTop)
onActivated(() => {
  if (detailEl.value) detailEl.value.scrollTop = detailScroll
})
watch(shown, () => {
  detailScroll = 0
  if (detailEl.value) detailEl.value.scrollTop = 0
})
</script>

<template>
  <div>
    <!-- the picture stands beside the text down to 320px; the `hidden` are for another font size in the browser, where the
         breakpoints come at other widths and there is no place for it -->
    <Band
      :title="t('nav.moves')"
      art="manectric"
      art-class="art-moves"
    >
      <!-- the number is there with the data; its line keeps the place -->
      <span class="block" :class="{ invisible: !movedex }">{{ t('moves.lead', { n: all.length, game: cartridge(game).name }) }}</span>
      {{ t('moves.leadPick') }}
      <template #side><GameCovers :game="game" /></template>
    </Band>

    <div class="wrap flex flex-col gap-5.5 pt-4.5 pb-10 min-[640px]:pt-6.5 min-[640px]:pb-18">
      <section :aria-label="t('pokedex.filters')" class="flex flex-wrap items-center gap-x-2.5 gap-y-3">
        <div class="flex w-full gap-2 min-[640px]:contents">
          <SearchField
            v-model="searchText"
            maxlength="40"
            :label="t('moves.search')"
            :placeholder="t('moves.placeholder')"
            class="flex-1 max-[640px]:[&_input]:pr-1 min-[640px]:flex-[1_1_15rem] min-[1280px]:max-w-85"
          />
          <button
            type="button"
            aria-haspopup="dialog"
            :aria-expanded="filtersOpen"
            class="press flex h-12 shrink-0 cursor-pointer items-center gap-2 rounded-lg bg-control px-3.5 text-[0.9375rem] font-bold min-[640px]:hidden"
            @click="filtersOpen = true"
          >
            <Icon name="filter" :size="18" />{{ t('pokedex.filters') }}
          </button>
        </div>

        <!-- wider screens: `contents` lays the controls into this row and the types under it -->
        <Sheet
          :open="filtersOpen" full
          :title="t('pokedex.filters')" :close-label="t('common.close')"
          class="contents"
          @close="filtersOpen = false"
        >
          <div class="flex flex-col gap-7 pt-1.5 min-[640px]:contents">
            <div class="flex flex-col items-start gap-3 min-[640px]:contents">
              <h3 class="font-display text-[2.125rem] min-[640px]:hidden">{{ t('moves.classFilter') }}</h3>
              <Segmented :size="isPhone ? 'sm' : 'md'" :model-value="filters.class" :options="classOptions" :label="t('moves.classFilter')" @update:model-value="set({ class: $event })" />
            </div>
            <div class="flex flex-col items-start gap-3 min-[640px]:contents">
              <h3 class="font-display text-[2.125rem] min-[640px]:hidden">{{ t('moves.machines') }}</h3>
              <Chip :pressed="filters.tm" @click="set({ tm: !filters.tm })">{{ t('moves.tmOnly') }}</Chip>
            </div>
            <div class="flex flex-col gap-3 min-[640px]:order-1 min-[640px]:block min-[640px]:min-w-0 min-[640px]:basis-full">
              <h3 class="font-display text-[2.125rem] min-[640px]:hidden">{{ t('moves.typeFilter') }}</h3>
              <TypeRow :types="TYPES" :chosen="filters.type ? [filters.type] : []" :label="t('moves.typeFilter')" @toggle="toggleType" />
            </div>
          </div>
          <template #footer>
            <div class="flex gap-2.5 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Btn primary class="flex-1" @click="filtersOpen = false">{{ t('moves.show', { n: rows.length }, rows.length) }}</Btn>
              <Btn @click="resetFilters">{{ t('common.reset') }}</Btn>
            </div>
          </template>
        </Sheet>

        <div class="flex flex-wrap items-center gap-2 max-[640px]:w-full min-[640px]:ml-auto">
          <p role="status" class="mr-auto font-display text-[2.375rem] whitespace-nowrap">{{ movedex ? t('moves.count', { n: rows.length }, rows.length) : '\u00a0' }}</p>
          <button
            v-for="{ key, label, off } in activeFilters" :key="key"
            type="button"
            :aria-label="t('pokedex.removeFilter', { name: label })"
            class="press flex h-11 cursor-pointer items-center gap-2 rounded-lg bg-white pr-2.5 pl-3.5 text-[0.9375rem] leading-none font-bold text-on-light min-[640px]:hidden"
            @click="set(off)"
          >
            {{ label }}<Icon name="close" :size="18" />
          </button>
        </div>
      </section>

      <EmptyState v-if="failed" class="on-panel rounded-[10px]" :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')">
        <template #picture><img :src="porygon" alt="" width="128" height="128" class="pixelated" /></template>
        <template #actions><Btn primary :disabled="loading" :aria-busy="loading" @click="load">{{ t('common.retry') }}</Btn></template>
      </EmptyState>

      <EmptyState v-else-if="isEmpty" class="on-panel rounded-[10px]" :title="t('moves.empty')" :hint="t('moves.emptyHint')">
        <template #picture><img :src="snorlax" alt="" width="128" height="128" class="pixelated" /></template>
        <template #actions><Btn primary @click="resetFilters">{{ t('moves.resetFilters') }}</Btn></template>
      </EmptyState>

      <!-- the columns of the move are in px: they hold two, three, four or five sprites at ×2 beside each other -->
      <div
        class="columns grid items-start gap-4"
      >
        <!-- the page scrolls the list (a scroll box of its own would lose its position under KeepAlive) -->
        <section v-show="!failed && !isEmpty" class="@container min-w-0 overflow-clip rounded-[10px] bg-panel" :aria-busy="!movedex">
          <div v-if="!movedex" class="flex flex-col gap-5.5 p-5 [--control:var(--line)]">
            <p class="sr-only">{{ t('common.loading') }}</p>
            <Skeleton v-for="i in 14" :key="i" :h="22" />
          </div>

          <!-- `--rest`: the columns beside the names (their widths are in the head) and the padding of a name. What is left is the
               width of the names, so no name needs a container of its own: 353 of them make the layout a third slower. -->
          <table
            v-else
            class="list w-full text-sm leading-tight"
          >
            <!-- the column heads stay under the header while the page scrolls (the header is sticky from 640px) -->
            <thead>
              <tr class="text-left text-[0.8125rem] text-soft *:sticky *:top-0 *:z-10 *:h-10.5 *:border-b *:border-line *:bg-panel *:px-[3.5px] *:font-semibold min-[640px]:*:top-(--header) @min-[32rem]:text-sm @min-[32rem]:*:h-11.5 @min-[32rem]:*:px-1.5">
                <th scope="col" class="first:pl-3 @min-[32rem]:first:pl-5" :aria-sort="filters.tm ? null : 'ascending'">{{ t('moves.col.move') }}</th>
                <th scope="col" class="w-[4.2rem] @min-[25rem]:w-[4.75rem] @min-[32rem]:w-[5.8rem]">{{ t('moves.col.type') }}</th>
                <th scope="col" class="w-[3.95rem] @max-[19.5rem]:hidden @min-[25rem]:w-[4.25rem] @min-[32rem]:w-[4.95rem]">{{ t('moves.col.class') }}</th>
                <th scope="col" class="w-[2.95rem] text-right @max-[15rem]:hidden @min-[32rem]:w-[3.5rem]">{{ t('moves.col.power') }}</th>
                <th scope="col" class="w-[2.9rem] text-right @max-[25rem]:hidden @min-[32rem]:w-[3.8rem]"><abbr :title="t('moves.accuracy')" class="no-underline">{{ t('moves.col.accuracy') }}</abbr></th>
                <th scope="col" class="w-[3.5rem] text-right last:pr-3 @min-[32rem]:w-[4.65rem] @min-[32rem]:last:pr-5" :aria-sort="filters.tm ? 'ascending' : null">{{ t('moves.col.tm') }}</th>
              </tr>
            </thead>
            <tbody>
              <!-- the move name is the row's button (Tab, Enter / Space); a click anywhere on the row does the same -->
              <tr
                v-for="m in rows" :key="m.name"
                v-memo="[m, selected === m.name, locale]"
                class="cursor-pointer *:h-12 *:border-b *:px-[3.5px] @min-[32rem]:*:h-[2.6875rem] @min-[32rem]:*:px-1.5"
                :class="selected === m.name ? 'on-accent font-bold *:border-accent' : 'font-medium *:border-line hover:bg-line/50'"
                @click="toggleMove(m.name)"
              >
                <th scope="row" class="text-left first:pl-3 @min-[32rem]:first:pl-5">
                  <button
                    type="button"
                    :aria-pressed="selected === m.name"
                    class="flex h-full w-full cursor-pointer items-center rounded-md text-left font-display text-[min(var(--max),(100cqi-var(--rest))/var(--em))] leading-none whitespace-nowrap focus-visible:-outline-offset-2"
                    :style="{ '--em': lineEm(m.label) }"
                  >{{ m.label }}</button>
                </th>
                <!-- no TypeBadge: 353 components more cost 25 of the 200 ms that a filter may take on a slow phone -->
                <td><span class="block rounded-[5px] py-1.75 text-center text-[0.8125rem] leading-none font-semibold text-white @min-[32rem]:text-sm" :style="{ background: `var(--color-type-${m.type})` }">{{ t(`types.${m.type}`) }}</span></td>
                <td class="@max-[19.5rem]:hidden">{{ t(CLASS_STYLE[m.class].key) }}</td>
                <td class="text-right tabular-nums @max-[15rem]:hidden">{{ m.power ?? '–' }}</td>
                <td class="text-right tabular-nums @max-[25rem]:hidden">{{ m.accuracy ?? '–' }}</td>
                <td class="text-right tabular-nums last:pr-3 @min-[32rem]:last:pr-5">{{ m.machine ?? '–' }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- the move: beside the list from 640px, a sheet over it on a phone, whatever the filters leave of the list -->
        <Sheet
          :open="!!selected" full
          :title="t('nav.moves')"
          :close-label="t('common.close')"
          :content-key="shown"
          keep-when-cached
          class="min-w-0 min-[640px]:sticky min-[640px]:top-[calc(var(--header)+0.625rem)]"
          :class="{ 'min-[640px]:hidden': failed || isEmpty }"
          @close="onSheetClose"
        >
          <!-- the 6px around it are for the focus frames, which a scroll box cuts off -->
          <div
            ref="detailEl"
            class="detail scrollbar-thin"
            @scroll.passive="onDetailScroll"
          >
            <MoveDetail v-if="detail" :game="game" :move="detail.move" :groups="detail.groups" :total="detail.total" />
            <Skeleton v-else :h="414" :rounded="10" />
          </div>
        </Sheet>
      </div>
    </div>
  </div>
</template>

<style>
/* The place of the picture in the band, counted from the edges of the `wrap`. */
.art-moves {
  @media (width < 18.5rem) { display: none; }
  @media (1281px <= width < 80rem) { display: none; }
  @media (1441px <= width < 90rem) { display: none; }
  @media (40rem <= width < 639px) { display: none; }
  @media (64rem <= width < 1023px) { display: none; }
  @media (80rem <= width < 1279px) { display: none; }
  @media (width < 40rem) { top: 0.25rem; right: -1.125rem; width: 10.875rem; }
  @media (width < 22.4rem) { right: -3.75rem; }
  @media (40rem <= width < 64rem) { top: 0.5rem; right: -0.75rem; width: 16.5rem; }
  @media (64rem <= width < 80rem) { top: 0; right: 25.75rem; width: 20.5rem; }
  @media (width >= 80rem) { top: -0.125rem; right: 29.75rem; width: 475px; }
}
</style>

<style scoped>
.columns {
  @media (width >= 640px) { grid-template-columns: minmax(0, 1fr) 268px; }
  @media (width >= 768px) { grid-template-columns: minmax(0, 1fr) 288px; gap: 1.25rem; }
  @media (width >= 1024px) { grid-template-columns: minmax(0, 1fr) minmax(0, 1.04fr); gap: 1.375rem; }
  @media (width >= 1280px) { grid-template-columns: 530px minmax(0, 1fr); }
}
.list {
  --max: 1.375rem;
  --rest: calc(15.35rem + 4px);
  table-layout: fixed; border-collapse: separate; border-spacing: 0;
  @container (width < 19.5rem) { --rest: calc(11.4rem + 4px); }
  @container (width < 15rem) { --rest: calc(8.45rem + 4px); }
  @container (width >= 25rem) { --rest: calc(19.1rem + 4px); }
  @container (width >= 32rem) { font-size: 0.9375rem; --max: 1.5625rem; --rest: 24.325rem; }
}
.detail {
  @media (width >= 640px) { margin: -0.375rem; max-height: calc(100dvh - var(--header) - 1.25rem); overflow-y: auto; padding: 0.375rem; }
}
</style>
