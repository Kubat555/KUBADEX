<script setup>
// The moves of a Pokémon in a game by the way it learns them. The title of the block comes in the default slot, beside the switch.
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import { VERSION_GROUPS } from '../data/games'
import { CLASS_STYLE } from '../lib/moveClass'
import { lineEm } from '../lib/titleSize'
import TypeBadge from './TypeBadge.vue'
import Icon from './ui/Icon.vue'
import Segmented from './ui/Segmented.vue'

const props = defineProps({
  moves: { type: Array, required: true }, // [{ name, learn: { vg: [[method, level]] } }]
  movedex: { type: Object, required: true }, // loadMoves(versionGroup)
  versionGroup: { type: String, required: true }, // picked by the page (its game switch)
})

const { t } = useI18n()

const METHODS = ['level-up', 'machine', 'tutor', 'egg', 'light-ball-egg']
const method = ref('level-up')

const availableMethods = computed(() =>
  METHODS.filter((m) => props.moves.some((mv) => mv.learn[props.versionGroup]?.some(([how]) => how === m))),
)
const methodOptions = computed(() => availableMethods.value.map((m) => ({ value: m, label: t(`methods.${m}`) })))

// another game or another entry may lack the open tab (e.g. no egg moves): fall back to the first one it has
watch(availableMethods, (list) => {
  if (!list.includes(method.value)) method.value = list[0] ?? 'level-up'
}, { immediate: true })

const byLevel = computed(() => method.value === 'level-up')

const rows = computed(() => {
  const out = []
  for (const mv of props.moves) {
    const entries = (mv.learn[props.versionGroup] ?? []).filter(([m]) => m === method.value)
    if (!entries.length) continue
    const data = props.movedex[mv.name]
    if (!data) continue
    out.push({ name: mv.name, level: Math.min(...entries.map(([, l]) => l)), ...data })
  }
  if (byLevel.value) out.sort((a, b) => a.level - b.level || a.label.localeCompare(b.label))
  else out.sort((a, b) => a.label.localeCompare(b.label))
  return out
})

// The breakpoints are Tailwind's xl and sm. On a wide screen a long list stands in two tables side by side, read one after the
// other; on a phone the row has four columns, the others come with the effect.
const ROWS_IN_ONE = 8
const isWide = useMedia('(width >= 80rem)')
// the page is 1440px wide at most: with a larger font in the browser that is too little for two
const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize)
const isPhone = useMedia('(width < 40rem)')

function useMedia(query) {
  const list = window.matchMedia(query)
  const matches = ref(list.matches)
  const update = () => { matches.value = list.matches }
  list.addEventListener('change', update)
  onBeforeUnmount(() => list.removeEventListener('change', update))
  return matches
}

const tables = computed(() => {
  const list = rows.value
  if (!isWide.value || remPx() > 18 || list.length <= ROWS_IN_ONE) return [list]
  const half = Math.ceil(list.length / 2)
  return [list.slice(0, half), list.slice(half)]
})

/** What a table is called for a screen reader: "Moves, Level Up", and of two "Moves, Level Up, Lv 1–25". */
function nameOf(list) {
  const name = [t('pokemon.sections.moves'), t(`methods.${method.value}`)]
  const [first, last] = [list[0], list.at(-1)]
  if (tables.value.length > 1) name.push(byLevel.value ? t('pokemon.where.level', { lv: `${first.level}–${last.level}` }) : `${first.label} – ${last.label}`)
  return name.join(', ')
}

// a move's effect opens in a row under it (a click or Enter, not a hover: phones have no hover)
const open = ref(new Set())
const toggle = (name) => (open.value.has(name) ? open.value.delete(name) : open.value.add(name))
watch([() => props.moves, () => props.versionGroup, method], () => open.value.clear())

const numberColumns = computed(() => (isPhone.value ? ['power'] : ['power', 'accuracy', 'pp']))
const numbers = (move) => numberColumns.value.map((column) => [column, move[column]])
const details = (move) => [
  [t('pokemon.moves.class'), t(CLASS_STYLE[move.class].key)],
  [t('pokemon.moves.accuracy'), move.accuracy ?? '–'],
  [t('pokemon.moves.pp'), move.pp],
]
</script>

<template>
  <div class="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
    <slot />
    <!-- on a phone as wide as the screen, in one line: with the padding of the control the four ways would need 354px -->
    <Segmented
      v-if="methodOptions.length > 1"
      v-model="method" :options="methodOptions" :label="t('pokemon.sections.moves')"
      class="max-sm:w-full max-sm:*:grow max-sm:*:px-2 max-sm:*:text-[0.9375rem] max-[23rem]:*:px-1 max-[23rem]:*:text-sm"
    />
  </div>

  <p v-if="!rows.length" class="rounded-[10px] on-panel px-4 py-6 text-base text-soft lg:px-6.5">
    {{ t('pokemon.moves.empty', { method: t(`methods.${method}`), game: VERSION_GROUPS[versionGroup].label }) }}
  </p>

  <div v-else class="grid gap-3.5" :class="tables.length > 1 ? 'grid-cols-2' : ''">
    <div v-for="(list, i) in tables" :key="i" class="overflow-hidden rounded-[10px] on-panel">
      <table class="moves" :class="{ alone: tables.length === 1 }" :aria-label="nameOf(list)">
        <colgroup>
          <col v-if="byLevel" class="level" />
          <col />
          <col class="type" />
          <col v-if="!isPhone" class="class" />
          <col v-for="column in numberColumns" :key="column" class="number" />
        </colgroup>
        <thead>
          <tr>
            <th v-if="byLevel" scope="col">{{ t('pokemon.moves.level') }}</th>
            <th scope="col">{{ t('pokemon.moves.move') }}</th>
            <th scope="col">{{ t('pokemon.moves.type') }}</th>
            <th v-if="!isPhone" scope="col">{{ t('pokemon.moves.class') }}</th>
            <th v-for="(column, n) in numberColumns" :key="column" scope="col" class="number" :class="{ last: n === numberColumns.length - 1 }">{{ t(`pokemon.moves.${column}`) }}</th>
          </tr>
        </thead>
        <tbody>
          <template v-for="r in list" :key="r.name">
            <tr class="move" :class="{ open: open.has(r.name) }" @click="toggle(r.name)">
              <td v-if="byLevel" class="font-display text-[min(1.5rem,7.5vw)]">{{ r.level }}</td>
              <td>
                <!-- the click lands on the row; the button gives the row a keyboard stop and announces open/closed -->
                <button type="button" :aria-expanded="open.has(r.name)">
                  <span class="name"><span class="title-fit block font-display whitespace-nowrap" :style="{ '--em': lineEm(r.label) }">{{ r.label }}</span></span>
                </button>
              </td>
              <td><TypeBadge :type="r.type" size="sm" class="plate" /></td>
              <td v-if="!isPhone">{{ t(CLASS_STYLE[r.class].key) }}</td>
              <td v-for="([column, value], n) in numbers(r)" :key="column" class="number" :class="{ last: n === numberColumns.length - 1 }">
                {{ value ?? '–' }}
                <Icon v-if="n === numberColumns.length - 1" name="chevron-down" :size="16" class="text-soft" :class="open.has(r.name) ? 'rotate-180' : ''" />
              </td>
            </tr>
            <tr v-if="open.has(r.name)" class="effect">
              <!-- lined up under the move name -->
              <td v-if="byLevel"></td>
              <td :colspan="(isPhone ? 2 : 3) + numberColumns.length">
                <dl v-if="isPhone" class="mb-1.5 flex gap-4">
                  <div v-for="[label, value] in details(r)" :key="label" class="flex gap-1.5">
                    <dt class="text-soft">{{ label }}</dt><dd class="font-semibold">{{ value }}</dd>
                  </div>
                </dl>
                <p>{{ r.effect }}</p>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </div>
  <p class="text-sm text-soft">{{ t('pokemon.moves.classNote') }}</p>
</template>

<style scoped>
.moves {
  --edge: 12px; /* the padding at both ends of a row */
  width: 100%;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 0.875rem;
  line-height: 1.2;
}
/* the vw are for a small phone and for a large font on a phone: the name of the move keeps its place */
col.level { width: calc(min(2rem, 9vw) + var(--edge)); }
col.type { width: min(5.25rem, 22vw); }
col.class { width: 5rem; }
col.number { width: 3.625rem; }
col.number:last-child { width: min(4.75rem, 20vw); }
th, td { height: 2.75rem; padding-inline: 4px; text-align: left; font-weight: 500; }
th { color: var(--soft); font-size: min(0.8125rem, 4vw); font-weight: 600; }
th.number, td.number { text-align: right; font-variant-numeric: tabular-nums; }
tr > :first-child { padding-left: var(--edge); }
tr > :last-child { padding-right: var(--edge); }
/* the arrow stands at the end of the row, behind the last number */
tr > .last { padding-right: calc(var(--edge) + 20px); }
.last { position: relative; }
.last svg { position: absolute; top: calc(50% - 8px); right: calc(var(--edge) - 4px); transition: rotate var(--dur-2); }
tbody td { border-top: 1px solid var(--line); }

.move { cursor: pointer; }
/* wider than the name on the left, so that the focus frame does not touch it */
.move button {
  display: grid;
  width: calc(100% + 8px);
  min-height: 2.75rem;
  margin-left: -8px;
  padding-left: 8px;
  cursor: pointer;
  align-items: center;
  text-align: left;
}
.move button:focus-visible { outline-offset: -3px; border-radius: 6px; }
.name { --max: 1.375rem; container-type: inline-size; }
.plate { width: 100%; padding-inline: 0; font-size: min(0.8125rem, 3.75vw); }
@media (hover: hover) { .move:hover { background: var(--line); } }
.open, .effect { background: color-mix(in srgb, var(--line) 45%, transparent); }
.effect td { height: auto; border-top: 0; padding-block: 2px 14px; font-size: 0.9375rem; line-height: 1.45; text-wrap: pretty; }

@media (width >= 40rem) {
  .moves { --edge: 20px; font-size: 0.9375rem; }
  th, td { padding-inline: 6px; }
  th { height: 2.875rem; font-size: 0.875rem; }
  col.level { width: calc(2.5rem + var(--edge)); }
  col.type { width: 5.875rem; }
  col.number:last-child { width: 4.75rem; }
  .name { --max: 1.5625rem; }
  .plate { max-width: 5.125rem; font-size: 0.875rem; }
}
/* one table in the whole width of the page: the columns share it */
@media (width >= 48rem) {
  .alone col.level { width: 9%; }
  .alone col.type, .alone col.class { width: 15%; }
  .alone col.number { width: 10%; }
}
</style>
