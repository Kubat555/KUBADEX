<script setup>
import { computed, nextTick, onActivated, onDeactivated, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import porygon2 from '../assets/shell/porygon2.webp'
import snorlax from '../assets/shell/snorlax.webp'
import { loadLocations, loadRows } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { REPEATABLE_METHODS, atPlace, locationsOf, placeByLocation } from '../lib/encounters'
import { wayAt } from '../lib/encounterWays'
import { dexList, eraRows } from '../lib/gameDex'
import { prefersLessMotion } from '../lib/motion'
import { gameOfRegion, pokemonPath } from '../lib/paths'
import { lineEm } from '../lib/titleSize'
import { GAMES, GAME_ORDER } from '../data/games'
import { useQueryState } from '../composables/useQueryState'
import { FONT_SCALE, REM, useIsPhone, useWidth } from '../composables/useWidth'
import kantoMap from '../data/maps/kanto.json'
import hoennMap from '../data/maps/hoenn.json'
import EncounterTile from '../components/EncounterTile.vue'
import GameCovers from '../components/GameCovers.vue'
import RegionMap from '../components/RegionMap.vue'
import Band from '../components/ui/Band.vue'
import Btn from '../components/ui/Btn.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import GameSprite from '../components/ui/GameSprite.vue'
import Icon from '../components/ui/Icon.vue'
import Segmented from '../components/ui/Segmented.vue'
import Skeleton from '../components/ui/Skeleton.vue'

const props = defineProps({ game: { type: String, required: true } })

const { t } = useI18n()

const maps = { kanto: kantoMap, hoenn: hoennMap }
const region = computed(() => GAMES[props.game].region) // the map is that of the game
/** the versions of the region, the game itself first */
const regionGames = computed(() => [props.game, ...GAME_ORDER.filter((g) => g !== props.game && GAMES[g].region === region.value)])

const files = shallowRef({}) // game → loadLocations()
const allRows = shallowRef(null) // loadRows()
const loading = ref(false)
const failed = ref(false) // the encounters could not be loaded: the list of a place shows an error with a retry, not an endless skeleton

// a retry keeps the error screen (its button busy) until the answer comes; api.js never caches a failed request
async function load() {
  const wanted = region.value
  loading.value = true
  try {
    const [rows] = await Promise.all([loadRows(), loadFiles(wanted)])
    allRows.value = rows
    if (wanted === region.value) failed.value = false
  } catch {
    if (wanted === region.value) failed.value = true
  } finally {
    if (wanted === region.value) loading.value = false
  }
}
async function loadFiles(r) {
  const versions = GAME_ORDER.filter((g) => GAMES[g].region === r)
  const list = await Promise.all(versions.map(loadLocations))
  files.value = { ...files.value, ...Object.fromEntries(versions.map((g, i) => [g, list[i]])) }
}
watch(region, load, { immediate: true })
const loaded = computed(() => Boolean(allRows.value) && regionGames.value.every((g) => files.value[g]))

/** Locations of a region with encounters that are not drawn on its map (roaming etc.), slug → name; empty until its files are loaded. */
function offMapOf(r) {
  const placed = placeByLocation(maps[r].places)
  const areas = Object.keys(files.value).filter((g) => GAMES[g].region === r).flatMap((g) => files.value[g].areas)
  return new Map(areas.filter((a) => a.region === r && !placed.has(a.location)).map((a) => [a.location, a.en]))
}

// The selected place lives in the URL query (shareable, restored by Back).
const MAP_SCHEMA = {
  place: { kind: 'text', max: 60 }, // slug of the selected place
}
const { state: filters, set } = useQueryState(MAP_SCHEMA, { routeName: 'map' })

// A place belongs to one region, so a link to a place of the other one (from the time when the address had no game) goes on
// to a game that shows it. Only while the page is on screen: a page coming back from KeepAlive gets the new query at once,
// but its new `game` only when the transition shows it.
const router = useRouter()
const onScreen = ref(false)
onActivated(() => (onScreen.value = true))
onDeactivated(() => (onScreen.value = false))

const isIn = (r, slug) => maps[r].places.some((pl) => pl.slug === slug) || offMapOf(r).has(slug)
const isForeign = computed(() => onScreen.value && Boolean(filters.value.place) && !isIn(region.value, filters.value.place))
const otherRegion = computed(() => (isForeign.value ? Object.keys(maps).find((r) => isIn(r, filters.value.place)) ?? null : null))
// a place that no map shows can still be an off-map one of the other region: only the files of that region know it
watch(() => isForeign.value && loaded.value && !otherRegion.value, (isUnknown) => {
  if (isUnknown) loadFiles(region.value === 'hoenn' ? 'kanto' : 'hoenn').catch(() => {}) // then nothing is selected
})
watch(otherRegion, (r) => {
  if (r) router.replace({ path: `/${gameOfRegion(r)}/map`, query: { place: filters.value.place } })
}, { flush: 'post' })

const isPhone = useIsPhone()
const regionMap = useTemplateRef('regionMap')
const placeSection = useTemplateRef('placeSection')
const scrollBehavior = () => (prefersLessMotion() ? 'instant' : 'smooth')
const LIST_HEAD = 200 // px of the list that must be on the screen: its title and the first of the tiles

// A click, not typing: the place goes to the URL at once, so Back from one of its Pokémon finds it selected. Where the list is
// below the screen the page goes there: otherwise a tap would seem to do nothing. Not for the keyboard: its focus is still on
// the map, and the next Tab would throw the page back.
async function pickPlace(slug) {
  set({ place: slug }, { immediate: true })
  await nextTick()
  const isBelow = placeSection.value?.getBoundingClientRect().top > window.innerHeight - LIST_HEAD
  if (isBelow && !document.activeElement?.matches(':focus-visible')) placeSection.value.scrollIntoView({ behavior: scrollBehavior() })
}

/** The chosen place, on the map or beside its legend, in the middle of the screen again. */
function backToMap() {
  const place = regionMap.value.$el.querySelector('[aria-pressed=true]')
  place.focus({ preventScroll: true })
  place.scrollIntoView({ behavior: scrollBehavior(), block: 'center', inline: 'center' })
}

const offMap = computed(() => (loaded.value
  ? [...offMapOf(region.value)].map(([slug, label]) => ({ slug, label, rows: rowsAt(props.game, { slug }) }))
  : []))

/** the place named in the URL: drawn on the region's map or listed off-map; anything else selects nothing */
const selected = computed(() => {
  const slug = filters.value.place
  if (!slug) return null
  const placed = maps[region.value].places.find((pl) => pl.slug === slug)
  return placed ?? offMap.value.find((o) => o.slug === slug) ?? null
})

/** species → its row in the game, in the form that the game has */
const rowById = computed(() => new Map(
  dexList(eraRows(allRows.value, props.game), props.game, null).map(({ number, row }) => [number, row]),
))
const spriteSet = computed(() => cartridge(props.game).spriteSet)

/** every Pokémon of a place once, by National number */
function rowsAt(version, place) {
  const ids = atPlace(files.value[version], locationsOf(place)).flatMap(({ mons }) => mons.map(({ id }) => id))
  return [...new Set(ids)].sort((a, b) => a - b).map((id) => rowById.value.get(id))
}

// --- the versions of the region: which one the list shows ---

const version = ref(props.game)
watch([() => props.game, () => filters.value.place], () => (version.value = props.game))

/** Options of the switch, with the number of Pokémon; empty while they load and where no version has any. */
const versions = computed(() => {
  if (!selected.value || !loaded.value) return []
  const counts = regionGames.value.map((game) => ({ game, n: rowsAt(game, selected.value).length }))
  if (counts.every(({ n }) => n === 0)) return []
  return counts.map(({ game, n }) => ({ value: game, label: t('map.version', { game: GAMES[game].label, n }) }))
})

const placeRows = computed(() => (selected.value && loaded.value ? rowsAt(version.value, selected.value) : []))

// --- the head of the map: the name of the place and its Pokémon, as many as there is room for ---

const SPRITE = 64

const headName = computed(() => selected.value?.label ?? maps[region.value].label)
/** In px; beside the name there is always room for three sprites. */
function nameSize(width, isWide) {
  const free = width - (isWide ? 24 + 26 + 3 * SPRITE + 14 : 32)
  return Math.min((isWide ? 7.75 : 6.3125) * REM, free / lineEm(headName.value))
}

/** `{ box, columns, rows, more }`: the sprites in twice their size if all of them fit so, else as many as fit and "+N". */
function lineUp(width, isWide) {
  const rows = placeRows.value
  const free = isWide ? width - 24 - 26 - 14 - nameSize(width, isWide) * lineEm(headName.value) : width - 32
  if (rows.length * (isWide ? 2 * SPRITE : 119) <= free) return { box: 2 * SPRITE, columns: rows.length, rows, more: 0 }
  const perLine = Math.floor(free / (isWide ? SPRITE : 58))
  const room = perLine * (isWide ? 1 : 2)
  const shown = rows.length <= room ? rows : rows.slice(0, room - 1)
  const more = rows.length - shown.length
  const cells = shown.length + (more ? 1 : 0)
  return { box: SPRITE, columns: cells <= perLine ? cells : Math.ceil(cells / 2), rows: shown, more }
}

// --- the list: the ways to meet a Pokémon, in rows that are always full ---

const content = useTemplateRef('content')
const width = useWidth(content)
const gap = computed(() => (isPhone.value ? 10 : 14))
/** How many tiles of at least `min` px stand side by side. */
const perRow = (min) => Math.floor((width.value + gap.value) / (min * FONT_SCALE + gap.value))

const groups = computed(() => atPlace(files.value[version.value], locationsOf(selected.value)).map(({ method, mons }) => ({
  method,
  way: wayAt(method, selected.value),
  mons: mons.map((mon) => ({ ...mon, row: rowById.value.get(mon.id) })),
  spare: mons.some((mon) => mon.varies),
  // three and more in the grass or in a cave are the main thing of a place
  isBig: method === 'walk' && mons.length > 2 && !isPhone.value,
})))

/**
 * `[{ columns, groups }]`. A group with fewer tiles than a row holds shares it with others that fill it up, and the order of
 * the groups on the page is that in the document.
 */
const listRows = computed(() => {
  const capacity = isPhone.value ? 1 : Math.min(3, Math.max(1, perRow(345)))
  const rows = []
  const left = [...groups.value]
  while (left.length) {
    const row = [left.shift()]
    let room = row[0].isBig ? 0 : capacity - row[0].mons.length
    while (room > 0) {
      const fits = left.filter((group) => !group.isBig && group.mons.length <= room)
      const next = fits.find((group) => group.mons.length === room) ?? fits[0]
      if (!next) break
      left.splice(left.indexOf(next), 1)
      row.push(next)
      room -= next.mons.length
    }
    const columns = row.reduce((sum, group) => sum + group.mons.length, 0)
    rows.push({ columns, groups: row.map((group) => ({ ...group, ...tilesOf(group, columns, capacity) })) })
  }
  return rows
})

const isTrade = (method) => method === 'npc-trade'
/** Once per save file, and then for sure: gifts, eggs, static Pokémon. A roaming one has a chance. */
const isOnce = (method) => !REPEATABLE_METHODS.includes(method) && !method.startsWith('roaming')

/** How large the tiles of a group are: `look`, and for each one how many stand in its line. */
function tilesOf({ method, mons, isBig }, columns, capacity) {
  if (isBig) return { look: 'big', perLine: linesOf(mons.length, Math.min(6, Math.max(2, perRow(190)))) }
  if (columns === 1 && !isPhone.value && (groups.value.length === 1 || isTrade(method))) return { look: 'feature', perLine: [1] }
  return { look: 'row', perLine: linesOf(mons.length, capacity) }
}

/** Splits `n` tiles into full lines of nearly the same length, the shorter ones first: 7 of at most 6 → 3, 3, 3, 4, 4, 4, 4. */
function linesOf(n, most) {
  const lines = Math.ceil(n / most)
  return Array.from({ length: lines }, (_, i) => Math.floor((n + i) / lines)).flatMap((length) => Array(length).fill(length))
}
const basis = (length) => `calc((100% - ${(length - 1) * gap.value}px) / ${length} - 1px)`

// "Wild on Route 119", but "Wild in Fiery Path": that is a cave
const isOn = ({ kind, label }) => !['cave', 'forest'].includes(kind) && /\b(Route|Road|Path|Pass|Bridge|Islands?|Beach|Brink|Rock)\b/.test(label)
const NOT_WILD = ['gift', 'gift-egg', 'npc-trade']
/** Whether a Pokémon lives here in any version of the region; so it is for nearly every place while the encounters load. */
const isWild = computed(() => !loaded.value || regionGames.value.some((version) => (
  atPlace(files.value[version], locationsOf(selected.value)).some(({ method }) => !NOT_WILD.includes(method)))))
const wildKey = computed(() => (isOn(selected.value) ? 'map.wildOn' : 'map.wildIn'))
/** "Wild on Route 119"; only the name for a town with gifts and trades, and for the Pokémon that roam the region */
const isNameOnly = computed(() => !selected.value.kind || !isWild.value)
const titleSizes = computed(() => {
  const { label } = selected.value
  if (isNameOnly.value) return { '--line': lineEm(label), '--label': lineEm(label) }
  return { '--line': lineEm(t(wildKey.value, { place: label })), '--label': Math.max(lineEm(t(wildKey.value, { place: '' })), lineEm(label)) }
})
</script>

<template>
  <div>
    <Band
      :title="t('nav.map')"
      art="latias"
      art-class="art-map"
    >
      <span class="sm:hidden">{{ t('map.leadTap') }}</span>
      <span class="block max-w-80 max-sm:hidden md:max-lg:max-w-none xl:max-w-85 min-[90rem]:max-w-none">{{ t('map.lead', { region: maps[region].label }) }}</span>
      <template #side><GameCovers :game="game" /></template>
    </Band>

    <div class="map-page wrap pb-10 sm:pb-18">
      <div ref="content" />
      <RegionMap ref="regionMap" :map="maps[region]" :selected="selected?.slug" :sprite-set="spriteSet" @select="pickPlace($event.slug)">
        <template #head="{ width: seaWidth, isWide }">
          <div
            v-if="seaWidth"
            class="relative z-1 flex"
            :class="isWide ? 'min-h-32.25 items-end gap-6.5 pt-8 pr-3.5 pl-6' : 'flex-col gap-2 px-4 pt-6'"
          >
            <h2
              class="pointer-events-none flex shrink-0 items-end font-display leading-[0.78] whitespace-nowrap"
              :class="[selected ? 'text-accent' : 'text-white', { 'min-h-24.25': isWide }]"
              :style="{ fontSize: `${nameSize(seaWidth, isWide)}px` }"
            >{{ headName }}</h2>
            <p v-if="!selected" class="text-base leading-[1.45] font-medium text-pretty sm:text-[1.1875rem]" :class="{ '-mb-1.5': isWide }">{{ t('map.selectHint') }}</p>
            <template v-else-if="placeRows.length">
              <div
                v-for="line in [lineUp(seaWidth, isWide)]"
                :key="line.box"
                aria-hidden="true"
                class="grid min-w-0 flex-1 items-end justify-items-center"
                :class="{ '-mt-8': isWide, 'justify-end': isWide && line.box > SPRITE }"
                :style="{
                  gridTemplateColumns: `repeat(${line.columns}, ${isWide && line.box > SPRITE ? `${line.box}px` : 'minmax(0, 1fr)'})`,
                  gridAutoRows: isWide || line.box > SPRITE ? null : '58px',
                }"
              >
                <GameSprite v-for="row in line.rows" :key="row.slug" :set="spriteSet" :slug="row.slug" :box="line.box" />
                <span v-if="line.more" class="self-center font-display text-[2.125rem]">+{{ line.more }}</span>
              </div>
            </template>
            <!-- the room of the sprites while they load, so that the map does not jump -->
            <div v-else-if="!isWide && !loaded && !failed" class="h-29" />
          </div>
        </template>

        <template #beside>
          <div v-if="offMap.length" class="flex min-w-0 flex-wrap items-center gap-3 max-sm:w-full sm:gap-4">
            <span class="text-sm whitespace-nowrap text-soft sm:text-[0.96875rem]">{{ t('map.offMap') }}</span>
            <button
              v-for="place in offMap"
              :key="place.slug"
              type="button"
              :aria-pressed="selected?.slug === place.slug"
              class="press flex h-14 max-w-full shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg pr-4 pl-1.5 text-base leading-tight font-bold max-sm:grow"
              :class="selected?.slug === place.slug ? 'on-accent' : 'bg-panel'"
              @click="pickPlace(place.slug)"
            >
              <GameSprite v-for="row in place.rows" :key="row.slug" :set="spriteSet" :slug="row.slug" :box="SPRITE" class="-mx-1.5" />
              <span class="ml-3">{{ place.label }}</span>
            </button>
          </div>
          <Skeleton v-else-if="!failed" :w="240" :h="56" :rounded="8" />
        </template>
      </RegionMap>

      <section v-if="selected" ref="placeSection" class="mt-10 flex scroll-mt-5 flex-col gap-6.5 sm:mt-14 sm:gap-8.5">
        <div class="flex flex-wrap items-end justify-between gap-4">
          <!-- the switch goes below a name that would get too small beside it -->
          <div class="wild @container min-w-0 grow" :style="titleSizes">
            <h2 class="font-display leading-[0.8]">
              <template v-if="isNameOnly">{{ selected.label }}</template>
              <i18n-t v-else :keypath="wildKey" tag="span" scope="global">
                <template #place><span class="whitespace-nowrap max-sm:block">{{ selected.label }}</span></template>
              </i18n-t>
            </h2>
          </div>
          <div class="place-tools">
            <Btn class="to-map" @click="backToMap"><Icon name="map" :size="20" />{{ t('map.back') }}</Btn>
            <Segmented
              v-if="versions.length"
              v-model="version"
              :options="versions"
              :label="t('map.versionLabel')"
              class="map-versions"
            />
            <Skeleton v-else-if="!loaded && !failed" :w="300" :h="52" :rounded="8" />
          </div>
        </div>

        <div v-if="failed" class="on-panel rounded-[10px]">
          <EmptyState :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')">
            <template #picture><img :src="porygon2" alt="" width="128" height="128" class="pixelated" /></template>
            <template #actions><Btn primary :disabled="loading" :aria-busy="loading" @click="load">{{ t('common.retry') }}</Btn></template>
          </EmptyState>
        </div>

        <div v-else-if="!loaded" aria-busy="true" class="grid gap-2.5 sm:grid-cols-3 sm:gap-3.5">
          <p class="sr-only">{{ t('common.loading') }}</p>
          <Skeleton v-for="i in 6" :key="i" :h="isPhone ? 96 : 200" :rounded="8" />
        </div>

        <div v-else-if="!placeRows.length" class="on-panel rounded-[10px]">
          <EmptyState :title="t('map.none', { game: GAMES[version].label })">
            <template #picture><img :src="snorlax" alt="" width="128" height="128" class="pixelated" /></template>
          </EmptyState>
        </div>

        <template v-else>
          <div
            v-for="(line, i) in listRows"
            :key="i"
            class="grid gap-x-3.5 gap-y-6.5"
            :style="{ gridTemplateColumns: isPhone ? 'minmax(0, 1fr)' : `repeat(${line.columns}, minmax(0, 1fr))` }"
          >
            <div
              v-for="group in line.groups"
              :key="group.method"
              class="flex min-w-0 flex-col gap-2.5 sm:gap-3"
              :style="{ gridColumn: isPhone ? null : `span ${group.mons.length}` }"
            >
              <h3 class="flex items-center gap-2.5 font-display text-[2rem] sm:text-4xl">
                <Icon :name="group.way.icon" :size="isPhone ? 24 : 27" />{{ t(group.way.key) }}
              </h3>
              <ul class="flex flex-1 flex-wrap" :style="{ gap: `${gap}px` }">
                <li v-for="(mon, n) in group.mons" :key="mon.id" class="min-w-0" :style="{ flex: `1 1 ${basis(group.perLine[n])}` }">
                  <EncounterTile
                    :to="pokemonPath(game, mon.row)"
                    :row="mon.row"
                    :sprite-set="spriteSet"
                    :mon="mon"
                    :look="group.look"
                    :spare="group.spare"
                    :no-chance="isOnce(group.method)"
                    :name-only="isTrade(group.method)"
                  />
                </li>
              </ul>
            </div>
          </div>
        </template>
      </section>
    </div>
  </div>
</template>

<style>
/* The place of the picture in the band, counted from the edges of the `wrap`. */
.art-map {
  top: -0.75rem; right: -2.75rem; width: min(200px, 51vw);
  @media (width >= 40rem) { top: -1.5rem; right: -0.25rem; width: 17rem; }
  @media (width >= 48rem) { right: 0.25rem; }
  @media (width >= 64rem) { top: -0.5rem; right: 28.25rem; width: 15rem; }
  @media (width >= 80rem) { top: -1.25rem; right: 29.75rem; width: 23.25rem; }
  @media (width >= 90rem) { top: -2.25rem; right: 30.75rem; width: 25.25rem; }
}

/* the sea touches the band as long as both are as wide as the window, see RegionMap */
@media (width >= 856px) { .map-page { padding-top: 1.625rem; } }

/* The way back: above the name on a phone, on wider screens with the versions, beside the name or below it. */
.place-tools { display: contents; }
.to-map { order: -1; }
@media (width >= 40rem) { .place-tools { display: flex; flex-wrap: wrap; gap: 0.875rem; } }

/* three versions in one line of a phone */
@media (width < 40rem) { .map-versions button { padding-inline: 0.75rem; font-size: 0.9375rem; } }
@media (width < 360px) { .map-versions button { padding-inline: 0.5rem; font-size: 0.8125rem; } }
</style>

<style scoped>
/* On a phone "Wild on" and the name of the place are two lines of the same size. */
.wild { flex-basis: 100%; }
.wild h2 { font-size: min(5.5rem, 100cqi / var(--label)); }
@media (width >= 40rem) {
  .wild { flex-basis: min(100%, var(--line) * 3.75rem); }
  .wild h2 { font-size: min(5.25rem, 100cqi / var(--line)); }
}
</style>
