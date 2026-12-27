<script setup>
import { ref, shallowRef, computed, nextTick, watch, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTeamStore } from '../stores/team'
import { artUrl, loadPokemon, loadRows, spriteUrl } from '../lib/api'
import { cartridge, GEN3_GAMES } from '../lib/cartridges'
import { nameOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { ancestorIds, isObtainable } from '../lib/obtain'
import { speciesCards } from '../lib/speciesCards'
import { lineEm, wordEm } from '../lib/titleSize'
import { TYPES, defenseProfile, effectiveness, knownAbilities } from '../lib/typeChart'
import { specialFor } from '../data/specialEncounters'
import { dexNo, fmtMult } from '../lib/utils'
import { useMedia } from '../composables/useMedia'
import DamageTable from '../components/DamageTable.vue'
import GameCover from '../components/GameCover.vue'
import PokemonPicker from '../components/PokemonPicker.vue'
import TypeBadge from '../components/TypeBadge.vue'
import Band from '../components/ui/Band.vue'
import Btn from '../components/ui/Btn.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import GameSprite from '../components/ui/GameSprite.vue'
import Icon from '../components/ui/Icon.vue'
import SpriteImg from '../components/ui/SpriteImg.vue'
import porygon from '../assets/shell/porygon2.webp'

const props = defineProps({ game: { type: String, required: true } })

const { t } = useI18n()
const team = useTeamStore()
const isPhone = useMedia('(width < 40rem)')
const isDesktop = useMedia('(width >= 64rem)')
const isWide = useMedia('(width >= 80rem)')
const isFull = useMedia('(width >= 90rem)')

// ---- the members ----
const rows = shallowRef(null)
const loading = ref(false)
const failed = ref(false) // the names and types could not be loaded: an error with a retry; the saved team stays as it is
async function load() {
  loading.value = true
  try {
    rows.value = await loadRows()
    failed.value = false
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
load()

const cards = computed(() => new Map(speciesCards(rows.value ?? [], props.game).map((row) => [row.species, row])))
/** The six slots: `{ row, takes }` or null. A saved number that is not of a Pokémon in these games is an empty slot. */
const slots = computed(() => team.slots.map((id) => {
  const row = cards.value.get(id)
  return row ? { row, takes: defenseProfile(row.types, undefined, knownAbilities(row.species)) } : null
}))
const members = computed(() => slots.value.filter(Boolean))
const filled = computed(() => members.value.map(({ row }) => row.species))

const colorOf = ({ row }) => `var(--color-type-${row.types[0]})`
const spriteSet = computed(() => cartridge(props.game).spriteSet)

// ---- an empty slot on a phone ----
// It is a tab: the field and the list have the whole width under its line. One is open at a time, at first the first one.
const COLS = 3
const chosenSlot = ref(-1)
const isFree = (i) => (rows.value ? slots.value[i] === null : team.slots[i] === null)
const openSlot = computed(() => (isFree(chosenSlot.value) ? chosenSlot.value : team.slots.findIndex((_, i) => isFree(i))))
const endsOpenLine = (i) => openSlot.value >= 0 && i === Math.floor(openSlot.value / COLS) * COLS + COLS - 1
const panelId = useId()
const picker = ref(null)
async function openTab(i) {
  chosenSlot.value = i
  await nextTick() // the field may move to the other line
  picker.value?.[0]?.focus()
}

// ---- where the focus goes ----
// What had it is gone after a pick or a removal. What can take it in each slot: the field or, on a phone, the tab of an empty
// one, the cross of a member.
const slotParts = []
const isTouch = useMedia('(pointer: coarse)')
async function focusSlot(i) {
  await nextTick()
  slotParts[i]?.focus({ list: false })
}
function pick(i, id) {
  team.setSlot(i, id)
  const next = team.slots.map((_, k) => (i + 1 + k) % team.slots.length).find(isFree)
  focusSlot(next ?? i)
}
function remove(i) {
  team.remove(i)
  if (isPhone.value || !isTouch.value) focusSlot(i) // else the field would open the keyboard of a tablet
}
function clear() {
  team.clear()
  if (isPhone.value || !isTouch.value) focusSlot(0)
}

// ---- what the types say ----
const shared = computed(() => TYPES
  .map((type) => ({ type, weak: members.value.filter(({ takes }) => takes[type] > 1) }))
  .filter(({ weak }) => weak.length >= 2))

/** the types that no member hits super-effectively with a move of its own type */
const notCovered = computed(() => {
  const own = [...new Set(members.value.flatMap(({ row }) => row.types))]
  if (!own.length) return []
  return TYPES.filter((type) => own.every((attack) => effectiveness(attack, type) < 2))
})

// The two panels stand side by side while they are about equally high; what is higher needs the whole width.
const areBeside = computed(() => {
  const { length } = shared.value
  if (!length || length > 4) return false
  const inPlate = (isWide.value ? 2 : 1) + (length === 3 ? 0 : 1) // sprites side by side
  const lines = Math.ceil(Math.max(...shared.value.map(({ weak }) => weak.length)) / inPlate)
  const { length: others } = notCovered.value
  return lines < 3 && Math.ceil(others / (others > 6 ? 3 : 2)) >= lines * (length === 4 ? 2 : 1)
})
/** For each of `count` plates how many are in its line: at most `max`, and no line is much shorter than another. */
function lineSizes(count, max) {
  const lines = Math.ceil(count / max)
  return Array.from({ length: lines }, (_, i) => Math.ceil((count - i) / lines)).flatMap((size) => Array(size).fill(size))
}
const sharedLines = computed(() => lineSizes(shared.value.length, isDesktop.value && !areBeside.value ? 5 : 3))
const otherLines = computed(() => (isDesktop.value && !areBeside.value ? lineSizes(notCovered.value.length, 6) : null))
// One plate has its name and its sprites in a line. Wide ones have sprites at ×2.
const spriteBox = ({ weak }) => {
  const { length } = shared.value
  const isLarge = length === 1
    ? (isDesktop.value && weak.length === 2) || (isFull.value && weak.length === 3)
    : isFull.value && length === 2 && weak.length === 2
  return isLarge ? 128 : 64
}

// ---- where to find them ----
const details = ref({}) // id → its entry
const detailsFailed = ref(false)

/** The entry with those of its pre-evolutions, `ancestors`, the nearest first: where to get it depends on them too. */
async function loadMember(id) {
  const detail = await loadPokemon(id)
  const ancestors = await Promise.all(ancestorIds(detail.evolution, id).map(loadPokemon))
  return { ...detail, ancestors }
}
async function loadDetails() {
  const missing = filled.value.filter((id) => !details.value[id])
  const answers = await Promise.allSettled(missing.map(loadMember))
  answers.forEach(({ value }, i) => { if (value) details.value[missing[i]] = value })
  detailsFailed.value = answers.some(({ status }) => status === 'rejected')
}
watch(filled, loadDetails, { immediate: true })

/** by game, by the rule of "Where to find" on the page of a Pokémon; `ok` is null while the entry of a member is loading */
const availability = computed(() => GEN3_GAMES.map((game) => {
  const tiles = members.value.map((member) => {
    const p = details.value[member.row.species]
    return { member, ok: p ? isObtainable({ p, version: game, ancestors: p.ancestors, specialFor }) : null }
  })
  return { game, tiles, count: tiles.some(({ ok }) => ok === null) ? null : tiles.filter(({ ok }) => ok).length }
}))
const tileText = ({ member, ok }, game) => {
  if (ok === null) return nameOf(member.row)
  return t(ok ? 'team.inGame' : 'team.notInGame', { name: nameOf(member.row), game: cartridge(game).name })
}
</script>

<template>
  <div>
    <!-- the picture stands beside the text down to 320px; the `hidden` are for another font size in the browser, where the
         breakpoints come at other widths and there is no place for it -->
    <Band
      :title="t('nav.team')"
      art="latios"
      art-class="art-team"
    >
      <span class="block max-w-42 sm:max-w-none">{{ t('team.lead') }}</span>
      <template v-if="team.slots.some(Boolean)" #side>
        <Btn @click="clear"><Icon name="close" />{{ t('team.clear') }}</Btn>
      </template>
    </Band>

    <!-- the clip is for the empty edges of the small pictures in the last column of the table -->
    <div class="wrap flex flex-col gap-11 pt-4 pb-10 overflow-x-clip sm:gap-16 sm:pt-6.5 sm:pb-18">
      <EmptyState v-if="failed" class="on-panel rounded-[10px]" :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')">
        <template #picture><img :src="porygon" alt="" width="128" height="128" class="pixelated" /></template>
        <template #actions><Btn primary :disabled="loading" :aria-busy="loading" @click="load">{{ t('common.retry') }}</Btn></template>
      </EmptyState>

      <template v-else>
        <div class="flex flex-col gap-6.5 sm:gap-6">
          <div class="grid grid-cols-3 gap-2 sm:gap-3.5 lg:grid-cols-6" :aria-busy="!rows">
            <template v-for="(member, i) in slots" :key="i">
              <article v-if="member" class="@container relative flex min-w-0 flex-col overflow-hidden rounded-[10px] bg-panel">
                <RouterLink
                  :to="pokemonPath(game, member.row)"
                  class="on-tile press flex h-42 flex-col px-2.25 pt-3.5 pb-1 focus-visible:-outline-offset-4 sm:h-64 sm:px-4 sm:pt-4.5 sm:pb-1.5 lg:h-60 xl:h-72.5"
                  :style="{ '--tile': colorOf(member) }"
                >
                  <span class="font-display text-xl sm:text-[1.625rem]">{{ dexNo(member.row.species) }}</span>
                  <span class="@container mt-5 block sm:mt-4">
                    <span
                      class="title-fit block font-display leading-[0.84] whitespace-nowrap [--max:min(2.71875rem,25cqi)]"
                      :style="{ '--em': lineEm(nameOf(member.row)) }"
                    >{{ nameOf(member.row) }}</span>
                  </span>
                  <img :src="artUrl(member.row.slug)" alt="" width="475" height="475" class="-mx-2.25 h-0 w-[calc(100%+1.125rem)] max-w-none flex-1 object-contain sm:-mx-4 sm:w-[calc(100%+2rem)]" />
                </RouterLink>
                <button
                  :ref="(el) => { slotParts[i] = el }"
                  type="button"
                  :aria-label="t('team.remove', { name: nameOf(member.row) })"
                  class="press absolute top-0 right-0 grid size-11 cursor-pointer place-items-center rounded-lg text-white sm:top-1.5 sm:right-1.5 sm:bg-black/24"
                  @click="remove(i)"
                >
                  <Icon name="close" />
                </button>
                <p class="pt-2.25 pr-1 pb-2.75 pl-2.25 text-[min(0.8125rem,14.5cqi)] leading-[1.3] font-semibold tracking-[-0.01em] @min-[11.2rem]:hidden sm:px-4 sm:text-[0.9375rem]">{{ member.row.types.map((type) => t(`types.${type}`)).join(', ') }}</p>
                <div class="flex gap-1.5 px-4 pt-3.5 pb-4 @max-[11.2rem]:hidden">
                  <TypeBadge v-for="type in member.row.types" :key="type" :type="type" size="sm" class="@max-[12.5rem]:px-2" />
                </div>
              </article>

              <!-- a saved member before its name is here: its plate, not an empty slot -->
              <div v-else-if="!isFree(i)" class="min-h-51 animate-pulse rounded-[10px] bg-panel sm:min-h-74 xl:min-h-87">
                <p class="sr-only">{{ t('common.loading') }}</p>
              </div>

              <!-- an empty slot: the field is in it, on a phone under its line -->
              <button
                v-else-if="isPhone" :ref="(el) => { slotParts[i] = el }" type="button"
                :aria-label="t('team.addLabel', { n: i + 1 })"
                :aria-expanded="i === openSlot"
                :aria-controls="panelId"
                class="press @container flex min-h-51 cursor-pointer items-center justify-center bg-panel text-white"
                :class="i === openSlot ? '-mb-2 rounded-t-[10px]' : 'rounded-[10px]'"
                @click="openTab(i)"
              >
                <span aria-hidden="true" class="font-display text-[min(12.25rem,170cqi)] leading-[0.72]">{{ i + 1 }}</span>
              </button>
              <div v-else class="@container relative flex min-h-74 flex-col gap-2.5 rounded-[10px] bg-panel p-3 xl:min-h-87">
                <span aria-hidden="true" class="pointer-events-none flex flex-1 items-center justify-center font-display text-[min(17.875rem,156cqi)] leading-[0.72]">{{ i + 1 }}</span>
                <p aria-hidden="true" class="text-[min(1.0625rem,13cqi)] leading-tight font-bold whitespace-nowrap">{{ t('compare.add') }}</p>
                <PokemonPicker
                  :ref="(el) => { slotParts[i] = el }"
                  :game="game" :exclude="filled"
                  :placeholder="t(isFull ? 'team.placeholder' : 'common.search')" :label="t('team.addLabel', { n: i + 1 })"
                  @pick="pick(i, $event)"
                />
              </div>

              <div
                v-if="isPhone && endsOpenLine(i)"
                :id="panelId"
                class="col-span-3 flex flex-col gap-3 bg-panel px-3 pt-4 pb-3"
                :class="['rounded-[0_10px_10px_10px]', 'rounded-[10px]', 'rounded-[10px_0_10px_10px]'][openSlot % COLS]"
              >
                <p aria-hidden="true" class="text-lg leading-tight font-bold">{{ t('compare.add') }}</p>
                <PokemonPicker
                  ref="picker" inline
                  :game="game" :exclude="filled"
                  :placeholder="t('team.placeholder')" :label="t('team.addLabel', { n: openSlot + 1 })"
                  class="[&_input]:h-14 [&_input]:text-xl"
                  @pick="pick(openSlot, $event)"
                />
              </div>
            </template>
          </div>

          <!-- what the types say; without the one the other has the whole width -->
          <div v-if="shared.length || notCovered.length" class="grid gap-2.5 sm:gap-3.5" :class="{ 'lg:grid-cols-2': areBeside }">
            <section v-if="shared.length" class="flex min-w-0 flex-col gap-4 rounded-[10px] bg-panel px-4 py-4.5 sm:gap-5 sm:px-6.5 sm:py-6">
              <div class="@container flex flex-col gap-2">
                <h2 class="title-fit font-display [--max:2.375rem] sm:[--max:3rem]" :style="{ '--em': wordEm(t('team.sharedWeak')) }">{{ t('team.sharedWeak') }}</h2>
                <p class="text-[0.90625rem] leading-[1.4] text-soft sm:text-base">{{ t('team.sharedWeakHint') }}</p>
              </div>
              <ul class="flex flex-1 flex-wrap gap-2 sm:gap-2.5">
                <li
                  v-for="(plate, i) in shared" :key="plate.type"
                  class="team-plate on-tile @container flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg px-3.5 py-3"
                  :class="shared.length === 1 ? 'sm:px-5' : 'sm:flex-col sm:flex-nowrap sm:items-stretch sm:pt-4'"
                  :style="{ '--tile': `var(--color-type-${plate.type})`, '--in-line': sharedLines[i] }"
                >
                  <h3 class="title-fit font-display [--max:2.25rem] sm:[--max:2.75rem]" :style="{ '--em': lineEm(t(`types.${plate.type}`)) }">{{ t(`types.${plate.type}`) }}</h3>
                  <ul class="flex flex-wrap gap-x-3 gap-y-2" :class="shared.length === 1 ? 'ml-auto justify-end' : 'max-sm:ml-auto max-sm:justify-end sm:my-auto sm:justify-evenly sm:gap-x-1'">
                    <li v-for="member in plate.weak" :key="member.row.species" class="team-weak flex flex-col items-center gap-0.5" :class="`of-${plate.weak.length}`">
                      <GameSprite :set="spriteSet" :slug="member.row.slug" :box="spriteBox(plate)" />
                      <span class="sr-only">{{ nameOf(member.row) }}</span>
                      <span class="font-display" :class="spriteBox(plate) > 64 ? 'text-[2.125rem]' : 'text-[1.625rem]'">×{{ fmtMult(member.takes[plate.type]) }}</span>
                    </li>
                  </ul>
                </li>
              </ul>
            </section>

            <section v-if="notCovered.length" class="flex min-w-0 flex-col gap-4 rounded-[10px] bg-panel px-4 py-4.5 sm:gap-5 sm:px-6.5 sm:py-6">
              <div class="@container flex flex-col gap-2">
                <h2 class="title-fit font-display [--max:2.375rem] sm:[--max:3rem]" :style="{ '--em': wordEm(t('team.noStab')) }">{{ t('team.noStab') }}</h2>
                <p class="text-[0.90625rem] leading-[1.4] text-soft sm:text-base">{{ t('team.noStabHint') }}</p>
              </div>
              <!-- the plates of the last line share its width -->
              <ul class="flex flex-1 flex-wrap gap-2 sm:gap-2.5">
                <li
                  v-for="(type, i) in notCovered" :key="type"
                  class="@container flex min-h-14.5 grow items-center rounded-lg px-3.5 sm:min-h-16.5 sm:px-4.5"
                  :class="[notCovered.length > 6 ? 'basis-[calc(50%-0.5rem)] sm:basis-[calc(33.3%-0.625rem)]' : 'basis-[calc(50%-0.5rem)]', { 'team-plate': otherLines }]"
                  :style="{ background: `var(--color-type-${type})`, '--in-line': otherLines?.[i] }"
                >
                  <span
                    class="title-fit font-display [--max:2.125rem]"
                    :class="notCovered.length > 6 ? 'sm:[--max:2.125rem]' : 'sm:[--max:2.75rem]'"
                    :style="{ '--em': lineEm(t(`types.${type}`)) }"
                  >{{ t(`types.${type}`) }}</span>
                </li>
              </ul>
            </section>
          </div>

          <EmptyState v-if="rows && !members.length" :title="t('team.empty')" :hint="t('team.emptyHint')" />
        </div>

        <template v-if="members.length">
          <section class="flex flex-col gap-4 sm:gap-6">
            <div class="flex flex-col gap-2 sm:gap-2.5">
              <h2 class="font-display text-[2.875rem] sm:text-[4rem]">{{ t('team.defense') }}</h2>
              <p class="text-[0.90625rem] leading-[1.45] text-soft sm:text-[1.0625rem]">{{ t('team.defenseHint') }}</p>
            </div>
            <DamageTable :game="game" :members="members" :label="t('team.defense')" />
          </section>

          <section class="flex flex-col gap-4 sm:gap-6">
            <div class="flex flex-col gap-2 sm:gap-2.5">
              <h2 class="font-display text-[2.875rem] sm:text-[4rem]">{{ t('team.availability') }}</h2>
              <p class="max-w-190 text-[0.90625rem] leading-[1.45] text-soft sm:text-[1.0625rem]">{{ t('team.availabilityHint') }}</p>
            </div>
            <EmptyState v-if="detailsFailed" class="on-panel rounded-[10px]" :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')">
              <template #actions><Btn primary @click="loadDetails">{{ t('common.retry') }}</Btn></template>
            </EmptyState>
            <ul v-else class="team-games grid gap-2.5 sm:gap-3.5 lg:grid-cols-6">
              <li
                v-for="{ game: slug, tiles, count } in availability" :key="slug"
                class="flex min-w-0 flex-col gap-3 rounded-[10px] bg-panel p-3 sm:gap-4 sm:p-4 lg:col-span-2 lg:nth-[n+4]:col-span-3"
              >
                <div class="flex items-center gap-3 sm:gap-3.5">
                  <span class="w-13 shrink-0 sm:w-19"><GameCover :game="slug" /></span>
                  <div class="@container flex min-w-0 flex-1 flex-wrap items-center justify-between gap-1.75 lg:flex-col lg:flex-nowrap lg:items-start lg:justify-center">
                    <h3 class="title-fit font-display whitespace-nowrap [--max:2rem]" :style="{ '--em': lineEm(cartridge(slug).name) }">{{ cartridge(slug).name }}</h3>
                    <p class="text-[0.9375rem] font-semibold" :class="{ 'text-bad': count !== null && count < tiles.length }">{{ count === null ? '\u00a0' : t('team.count', { n: count, total: tiles.length }) }}</p>
                  </div>
                </div>
                <!-- one line, from 1024px two; the tiles of the last one share its width -->
                <ul class="flex gap-1 sm:gap-1.5 lg:flex-wrap" :style="{ '--cols': tiles.length === 4 ? 2 : 3 }">
                  <li
                    v-for="tile in tiles" :key="tile.member.row.species"
                    class="flex h-12 min-w-0 flex-1 items-center justify-center rounded-md sm:h-17 lg:grow lg:basis-[calc((100%-0.75rem)/var(--cols))]"
                    :style="{ background: tile.ok === false ? 'var(--ground)' : colorOf(tile.member) }"
                  >
                    <span class="sr-only">{{ tileText(tile, slug) }}</span>
                    <span :class="{ 'opacity-38 grayscale': tile.ok === false }">
                      <SpriteImg v-if="isPhone" :src="spriteUrl(tile.member.row.species, 'icons')" alt="" :w="68" :h="56" centred class="-my-1" />
                      <GameSprite v-else :set="spriteSet" :slug="tile.member.row.slug" :box="64" />
                    </span>
                  </li>
                </ul>
              </li>
            </ul>
          </section>
        </template>
      </template>
    </div>
  </div>
</template>

<style>
/* The place of the picture in the band, counted from the edges of the `wrap`. */
.art-team {
  @media (width < 18.5rem) { display: none; }
  @media (1281px <= width < 80rem) { display: none; }
  @media (1441px <= width < 90rem) { display: none; }
  @media (40rem <= width < 639px) { display: none; }
  @media (64rem <= width < 1023px) { display: none; }
  @media (80rem <= width < 1279px) { display: none; }
  @media (width < 40rem) { top: -1.375rem; right: -4.25rem; width: 13.75rem; }
  @media (width < 22.4rem) { right: -5rem; }
  @media (40rem <= width < 64rem) { top: -3.5rem; right: -2rem; width: 20rem; }
  @media (64rem <= width < 80rem) { top: -4.25rem; right: 10rem; width: 22.5rem; }
  @media (80rem <= width < 90rem) { top: -6rem; right: 13rem; width: 26.25rem; }
  @media (width >= 90rem) { top: -6.5rem; right: 17.5rem; width: 27.25rem; }
}
/* five games in a row only where three sprites fit side by side into a card; before 3 + 2 */
.team-games {
  @media (width >= 87.5rem) {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    > li { grid-column: auto; }
  }
}
/* the plates of a line share its width; the 1px is for rounding */
.team-plate {
  flex: 1 1 100%;
  @media (width >= 40rem) { flex-basis: calc((100% - (var(--in-line) - 1) * 0.625rem) / var(--in-line) - 1px); }
}
/* sprites that need two lines: 2 + 2, 3 + 2 and 3 + 3, never one alone below the others */
.team-weak {
  &.of-4 { @container (width < 292px) { flex-basis: 40%; } }
  &.of-5, &.of-6 { @container (width < 444px) { flex-basis: 28%; } }
}
</style>
