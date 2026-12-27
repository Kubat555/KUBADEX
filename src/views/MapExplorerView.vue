<script setup>
import { ref, shallowRef, computed, watch, onActivated, onDeactivated } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { loadLocations, loadRows, spriteUrl } from '../lib/api'
import { atPlace, locationsOf, placeByLocation } from '../lib/encounters'
import { nameOf } from '../lib/names'
import { gameOfRegion, pokemonPath } from '../lib/paths'
import { GAMES, GAME_ORDER, METHOD_ICON_NAMES } from '../data/games'
import { dexNo } from '../lib/utils'
import { useQueryState } from '../composables/useQueryState'
import kantoMap from '../data/maps/kanto.json'
import hoennMap from '../data/maps/hoenn.json'
import GameTabs from '../components/GameTabs.vue'
import RegionMap from '../components/RegionMap.vue'
import PageHeader from '../components/ui/PageHeader.vue'
import Chip from '../components/ui/Chip.vue'
import Sheet from '../components/ui/Sheet.vue'
import Skeleton from '../components/ui/Skeleton.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import SpriteImg from '../components/ui/SpriteImg.vue'
import Icon from '../components/ui/Icon.vue'

const props = defineProps({ game: { type: String, required: true } })

const { t, te } = useI18n()

const maps = { kanto: kantoMap, hoenn: hoennMap }
const region = computed(() => GAMES[props.game].region) // the map is that of the game
/** the versions of the region, the game itself first */
const regionGames = computed(() => [props.game, ...GAME_ORDER.filter((g) => g !== props.game && GAMES[g].region === region.value)])

const files = shallowRef({}) // game → loadLocations()
const pokemon = shallowRef(null) // loadRows()
const loading = ref(false)
const failed = ref(false) // the encounters could not be loaded: the place panel shows an error with a retry, not an endless skeleton

// a retry keeps the error screen (its button busy) until the answer comes; api.js never caches a failed request
async function load() {
  const wanted = region.value
  loading.value = true
  try {
    const [rows] = await Promise.all([loadRows(), loadFiles(wanted)])
    pokemon.value = rows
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
const loaded = computed(() => Boolean(pokemon.value) && regionGames.value.every((g) => files.value[g]))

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

// a click, not typing: the place goes to the URL at once, so Back from one of its Pokémon finds it selected
const pickPlace = (slug) => set({ place: slug }, { immediate: true })

// Phone: the panel is a bottom sheet, open while a place is selected, and closing it clears the selection.
// The sheet also closes when the screen grows past phone width: then the selection stays, for the side panel.
function onSheetClose() {
  if (window.matchMedia?.('(max-width: 639px)').matches ?? true) pickPlace('')
}

const offMap = computed(() => (loaded.value ? [...offMapOf(region.value)].map(([slug, label]) => ({ slug, label })) : []))

/** the place named in the URL: drawn on the region's map or listed off-map; anything else selects nothing */
const selected = computed(() => {
  const slug = filters.value.place
  if (!slug) return null
  const placed = maps[region.value].places.find((pl) => pl.slug === slug)
  return placed ?? offMap.value.find((o) => o.slug === slug) ?? null
})

/** Pokémon of the selected place per version of its region; null until the encounter data is loaded */
const groups = computed(() => {
  if (!selected.value || !loaded.value) return null
  return regionGames.value.map((version) => ({ version, mons: monsIn(version, selected.value) })).filter((g) => g.mons.length)
})

/** `[{ row, methods: [{ method, many, min, max, chance, area }] }]` by National number */
function monsIn(version, place) {
  const byId = new Map()
  for (const { method, many, mons } of atPlace(files.value[version], locationsOf(place))) {
    for (const mon of mons) {
      if (!byId.has(mon.id)) byId.set(mon.id, { row: pokemon.value[mon.id - 1], methods: [] })
      byId.get(mon.id).methods.push({ ...mon, method, many })
    }
  }
  return [...byId.values()].sort((a, b) => a.row.id - b.row.id)
}

// a method without a `methods.*` label shows its data slug
const methodLabel = (method) => (te(`methods.${method}`) ? t(`methods.${method}`) : method)
const levels = (m) => (m.max !== m.min ? `${m.min}–${m.max}` : String(m.min))
/** "Lv 5–35 · 10%", or "Lv 33–40 · up to 65%, back" where the method has tables in several areas */
function encounterText({ many, chance, area, ...m }) {
  if (!many) return t('map.encounter', { lv: levels(m), chance })
  return `${t('pokemon.where.level', { lv: levels(m) })} · ${t(area ? 'map.upToArea' : 'map.upTo', { chance, area })}`
}
</script>

<template>
  <div class="wrap py-6">
    <PageHeader :title="t('map.title')" :accent="t('map.accent')">
      {{ t('map.subtitle') }}
      <template #actions>
        <GameTabs :game="game" />
      </template>
    </PageHeader>

    <div class="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <section class="animate-fadeup min-w-0 rounded-2xl border border-line bg-surface-1 p-4" style="animation-delay: 60ms">
        <RegionMap
          :map="maps[region]"
          :selected="selected?.slug"
          @select="pickPlace($event.slug)"
        />
        <div v-if="offMap.length" class="mt-3 border-t border-line pt-3">
          <h2 class="eyebrow">{{ t('map.offMap') }}</h2>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <Chip
              v-for="o in offMap" :key="o.slug"
              :pressed="selected?.slug === o.slug"
              @click="pickPlace(o.slug)"
            >{{ o.label }}</Chip>
          </div>
        </div>
      </section>

      <Sheet
        :open="!!selected"
        :title="selected?.label ?? t('map.selectTitle')"
        :close-label="t('common.close')"
        :content-key="selected?.slug"
        keep-when-cached
        class="animate-fadeup min-w-0 rounded-2xl border border-line bg-surface-1 p-5"
        style="animation-delay: 100ms"
        @close="onSheetClose"
      >
        <div v-if="!selected" class="grid h-full min-h-60 place-items-center text-center">
          <div>
            <p class="font-display text-base uppercase tracking-[1px] text-muted">{{ t('map.selectTitle') }}</p>
            <p class="mx-auto mt-2 max-w-60 text-sm text-dim text-pretty">{{ t('map.selectHint') }}</p>
          </div>
        </div>

        <template v-else>
          <!-- on a phone the sheet's own header carries the name -->
          <h2 class="mb-4 font-display text-2xl text-ink max-sm:hidden">{{ selected.label }}</h2>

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

          <div v-else-if="!groups" aria-busy="true" class="space-y-2">
            <p class="sr-only">{{ t('common.loading') }}</p>
            <Skeleton w="40%" :h="14" />
            <Skeleton v-for="i in 4" :key="i" :h="66" :rounded="8" />
          </div>

          <EmptyState v-else-if="!groups.length" :title="t('map.none', { game: GAMES[game].label })" />

          <div v-else class="scrollbar-thin space-y-5 sm:max-h-150 sm:overflow-y-auto sm:pr-1">
            <section v-for="g in groups" :key="g.version">
              <h3
                :data-game="g.version"
                class="sticky top-0 z-10 flex items-baseline gap-2 bg-surface-1 py-1 font-display text-base uppercase tracking-[1px] text-game-ink"
              >
                {{ GAMES[g.version].label }} <span class="num text-xs text-dim">{{ g.mons.length }}</span>
              </h3>
              <ul class="mt-1.5 space-y-1.5">
                <li v-for="mon in g.mons" :key="mon.row.id">
                  <RouterLink
                    :to="pokemonPath(game, mon.row)"
                    class="flex items-center gap-2 rounded-lg border border-line bg-bg/40 py-0.5 pl-1 pr-2.5 transition-colors hover:border-line2 hover:bg-surface-2"
                  >
                    <SpriteImg :src="spriteUrl(mon.row.id, 'gen3')" alt="" />
                    <div class="min-w-0">
                      <p class="text-sm font-medium text-ink">
                        <span class="num mr-1 text-xs text-dim">{{ dexNo(mon.row.id) }}</span>{{ nameOf(mon.row) }}
                      </p>
                      <ul class="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted tabular-nums">
                        <li v-for="(m, i) in mon.methods" :key="i" class="flex items-center gap-1">
                          <Icon v-if="METHOD_ICON_NAMES[m.method]" :name="METHOD_ICON_NAMES[m.method]" class="text-dim" />
                          {{ methodLabel(m.method) }} · {{ encounterText(m) }}
                        </li>
                      </ul>
                    </div>
                  </RouterLink>
                </li>
              </ul>
            </section>
          </div>
        </template>
      </Sheet>
    </div>
  </div>
</template>
