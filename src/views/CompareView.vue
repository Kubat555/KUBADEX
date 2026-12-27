<script setup>
import { ref, shallowRef, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { artUrl, loadAbilityNames, loadEntry, loadRows } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { eraAbilities, pickRow } from '../lib/gameDex'
import { nameOf, sublineOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { lineEm } from '../lib/titleSize'
import { defenseProfile } from '../lib/typeChart'
import { dexNo, STAT_ORDER } from '../lib/utils'
import { writeJSON } from '../lib/storage'
import { useMedia } from '../composables/useMedia'
import DamageTable from '../components/DamageTable.vue'
import PokemonPicker from '../components/PokemonPicker.vue'
import StatRadar from '../components/StatRadar.vue'
import TypeBadge from '../components/TypeBadge.vue'
import Band from '../components/ui/Band.vue'
import Btn from '../components/ui/Btn.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import GameSprite from '../components/ui/GameSprite.vue'
import Icon from '../components/ui/Icon.vue'
import SearchField from '../components/ui/SearchField.vue'
import porygon from '../assets/shell/porygon2.webp'

const props = defineProps({ game: { type: String, required: true } })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const isPhone = useMedia('(width < 40rem)')
const hasSlimRadar = useMedia('(64rem <= width < 80rem)')

const PLACES = 3

const rows = shallowRef(null)
const mons = shallowRef([])
const failed = ref(false) // something could not be loaded: an error with a retry

/** What the page of this species shows in the game; undefined for a number that is not of a Pokémon in it. */
function rowOf(species) {
  const row = rows.value?.[species - 1]
  return row?.id === species ? pickRow(rows.value, props.game, row.speciesSlug).row : undefined
}

// The query of this page: while it fades out, the route is that of the next one.
const asked = ref(route.query.p ?? '')
watch(() => route.query.p, (p) => { if (route.name === 'compare') asked.value = p ?? '' })

const ids = computed(() => {
  const numbers = String(asked.value).split(',').map(Number)
  return [...new Set(numbers)].filter(rowOf).slice(0, PLACES)
})

// the menu's COMPARE link reopens the last comparison of this tab
watch(ids, (list) => writeJSON('last-query:compare', list.length ? { p: list.join(',') } : {}, 'session'))

// Answers are applied only for the ids they were asked for: when the ids or the game change while a load is running
// (a quick add / remove, Back), the late answer is dropped, so the page always shows what the URL asks for.
let request = 0
const loading = ref(false)
async function load() {
  const token = ++request
  const { game } = props
  loading.value = true
  try {
    rows.value ??= await loadRows()
    if (token !== request) return
    const picked = ids.value.map(rowOf)
    const [abilityNames, ...entries] = await Promise.all([loadAbilityNames(), ...picked.map(({ slug }) => loadEntry(slug))])
    if (token !== request) return
    mons.value = picked.map((row, i) => {
      const abilities = eraAbilities(entries[i], game).map(({ slug }) => slug)
      return {
        row,
        stats: Object.fromEntries(STAT_ORDER.map((stat, at) => [stat, row.stats[at]])),
        abilityNames: abilities.map((slug) => abilityNames[slug]),
        height: entries[i].height / 10, // the data count in decimetres and hectograms
        weight: entries[i].weight / 10,
        takes: defenseProfile(row.types, undefined, abilities),
      }
    })
    failed.value = false
  } catch {
    if (token === request) failed.value = true
  } finally {
    if (token === request) loading.value = false
  }
}
watch([asked, () => props.game], load, { immediate: true })

const setIds = (list) => router.replace({ query: list.length ? { p: list.join(',') } : {} })
const add = (id) => !ids.value.includes(id) && setIds([...ids.value, id])
const remove = (id) => setIds(ids.value.filter((x) => x !== id))

const picker = ref(null)

// Always three places: a Pokémon, a plate while the one that the URL names is loading, or an empty one that leads to the field.
const places = computed(() => {
  const count = rows.value ? ids.value.length : String(asked.value).split(',').filter(Boolean).length
  return Array.from({ length: PLACES }, (_, i) => ({ mon: mons.value[i], isLoading: !mons.value[i] && i < count }))
})

// ---- who is ahead ----
// Of several that are equal each one is; a Pokémon alone is ahead of nobody.
const SCALE = 160 // the value of a full bar and of the outer ring of the figure; the few higher ones end there too
const leaders = (valueOf) => {
  if (mons.value.length < 2) return []
  const top = Math.max(...mons.value.map(valueOf))
  return mons.value.filter((mon) => valueOf(mon) === top)
}
const totalLeaders = computed(() => leaders(({ row }) => row.bst))
const bars = computed(() => STAT_ORDER.map((stat) => {
  const ahead = leaders(({ stats }) => stats[stat])
  return {
    stat,
    ahead,
    lines: mons.value.map((mon) => ({
      mon,
      value: mon.stats[stat],
      width: `${Math.min(100, (mon.stats[stat] / SCALE) * 100)}%`,
      isAhead: ahead.includes(mon),
      isQuiet: ahead.length > 0 && !ahead.includes(mon),
    })),
  }
}))

const colorOf = ({ row }) => `var(--color-type-${row.types[0]})`
const spriteSet = computed(() => cartridge(props.game).spriteSet)
</script>

<template>
  <div>
    <!-- On a phone a slim Pokémon: the title leaves little room, below 360px none. The other `hidden` are for another font size in
         the browser, where the breakpoints come at other widths and there is no place for the picture. -->
    <Band
      :title="t('nav.compare')"
      :art="isPhone ? 'medicham' : 'machamp'"
      art-class="sm:max-[639px]:hidden lg:max-[1023px]:hidden xl:max-[1279px]:hidden min-[1281px]:max-[80rem]:hidden min-[1441px]:max-[90rem]:hidden max-[22.4rem]:hidden max-sm:top-0.5 max-sm:-right-6.5 max-sm:w-35.5 sm:max-lg:top-1 sm:max-lg:-right-4 sm:max-lg:w-60 lg:max-xl:-top-1 lg:max-xl:right-97 lg:max-xl:w-72 xl:max-[90rem]:-top-1 xl:max-[90rem]:right-119 xl:max-[90rem]:w-84 min-[90rem]:-top-0.5 min-[90rem]:right-125.5 min-[90rem]:w-95"
    >
      <span class="block w-max max-w-[calc(100vw-2rem)]">{{ t('compare.lead') }}</span>
      <template #side>
        <div class="flex flex-col gap-2.5 max-lg:max-w-105 lg:w-90 xl:w-105">
          <p class="flex justify-between gap-3 text-[0.9375rem] font-bold sm:text-[1.0625rem]">
            <span aria-hidden="true">{{ t('compare.add') }}</span>
            <span>{{ t('compare.count', { n: ids.length, max: PLACES }) }}</span>
          </p>
          <SearchField v-if="ids.length === PLACES" disabled :label="t('compare.addLabel')" :placeholder="t('compare.full')" />
          <PokemonPicker
            v-else ref="picker"
            :game="game" :exclude="ids"
            :placeholder="t('compare.placeholder')" :label="t('compare.addLabel')"
            class="relative"
            @pick="add"
          />
        </div>
      </template>
    </Band>

    <div class="wrap flex flex-col gap-11 pt-4 pb-10 sm:gap-16 sm:pt-6.5 sm:pb-18">
      <EmptyState v-if="failed" class="on-panel rounded-[10px]" :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')">
        <template #picture><img :src="porygon" alt="" width="128" height="128" class="pixelated" /></template>
        <template #actions><Btn primary :disabled="loading" :aria-busy="loading" @click="load">{{ t('common.retry') }}</Btn></template>
      </EmptyState>

      <div v-else class="grid grid-cols-3 gap-2 sm:gap-3.5" :aria-busy="places.some(({ isLoading }) => isLoading)">
        <template v-for="({ mon, isLoading }, i) in places" :key="mon?.row.species ?? `place ${i}`">
          <article v-if="mon" class="@container relative flex min-w-0 flex-col overflow-hidden rounded-[10px] bg-panel">
            <RouterLink
              :to="pokemonPath(game, mon.row)"
              class="on-tile press flex h-53.5 flex-col px-2.25 pt-3.5 pb-1 focus-visible:-outline-offset-4 sm:h-72 lg:h-100 xl:h-125 @min-[17rem]:px-6.5 @min-[17rem]:pt-6"
              :style="{ '--tile': colorOf(mon) }"
            >
              <span class="font-display text-[1.3125rem] @min-[17rem]:text-[1.875rem]">{{ dexNo(mon.row.species) }}</span>
              <span class="@container mt-6 block @min-[17rem]:mt-3.5">
                <span
                  class="title-fit block font-display leading-[0.84] whitespace-nowrap [--max:min(6.1875rem,26.4cqi)]"
                  :style="{ '--em': lineEm(nameOf(mon.row)) }"
                >{{ nameOf(mon.row) }}</span>
              </span>
              <span v-if="sublineOf(mon.row)" class="mt-1.5 text-[0.8125rem] leading-tight font-semibold @min-[17rem]:mt-2.5 @min-[17rem]:text-lg">{{ sublineOf(mon.row) }}</span>
              <img :src="artUrl(mon.row.slug)" alt="" width="475" height="475" class="-mx-2.25 h-0 w-[calc(100%+1.125rem)] max-w-none flex-1 scale-107 object-contain @min-[17rem]:-mx-6.5 @min-[17rem]:w-[calc(100%+3.25rem)]" />
            </RouterLink>
            <button
              type="button"
              :aria-label="t('compare.remove', { name: nameOf(mon.row) })"
              class="press absolute top-0 right-0 grid size-11 cursor-pointer place-items-center rounded-lg text-white @min-[17rem]:top-3.5 @min-[17rem]:right-3.5 @min-[17rem]:bg-black/24"
              @click="remove(mon.row.species)"
            >
              <Icon name="close" />
            </button>

            <div class="flex flex-col gap-2.75 px-2.25 pt-3 pb-3.5 @min-[17rem]:gap-5.5 @min-[17rem]:px-6.5 @min-[17rem]:pt-5.5 @min-[17rem]:pb-6.5">
              <p class="text-[min(0.84375rem,15cqi)] leading-[1.3] font-semibold @min-[17rem]:hidden">{{ mon.row.types.map((type) => t(`types.${type}`)).join(', ') }}</p>
              <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-3.5">
                <div class="flex gap-2 @max-[17rem]:hidden">
                  <TypeBadge v-for="type in mon.row.types" :key="type" :type="type" class="@max-[25rem]:px-2.75 @max-[25rem]:py-1.75 @max-[25rem]:text-sm" />
                </div>
                <p class="flex flex-col gap-1.25 @min-[10.5rem]:flex-row @min-[10.5rem]:items-baseline @min-[10.5rem]:gap-2.5">
                  <span class="text-[0.8125rem] leading-tight text-soft @min-[17rem]:text-sm">{{ t('compare.total') }}</span>
                  <span
                    class="font-display text-[2.125rem] leading-[0.8] @min-[17rem]:text-[3.5rem]"
                    :class="{ 'text-accent': totalLeaders.includes(mon) }"
                  >{{ mon.row.bst }}</span>
                </p>
              </div>
              <!-- The longest word of an ability, "Synchronize", is 6em wide and has to fit into its column: that decides where the three
                   columns start and how large the text is on a phone. -->
              <dl class="grid gap-x-3 gap-y-2.75 text-[min(0.9375rem,13.3cqi)] leading-tight font-bold @min-[10.5rem]:grid-cols-2 @min-[17rem]:text-lg @min-[22.75rem]:grid-cols-[1.2fr_1fr_1fr]">
                <div class="flex min-w-0 flex-col gap-0.5 @min-[10.5rem]:col-span-2 @min-[17rem]:gap-1 @min-[22.75rem]:col-span-1">
                  <dt class="text-[0.8125rem] font-normal text-soft @min-[17rem]:text-sm">{{ t('pokemon.abilities', mon.abilityNames.length) }}</dt>
                  <dd class="wrap-anywhere">{{ mon.abilityNames.join(' / ') }}</dd>
                </div>
                <div class="flex min-w-0 flex-col gap-0.5 @min-[17rem]:gap-1">
                  <dt class="text-[0.8125rem] font-normal text-soft @min-[17rem]:text-sm">{{ t('pokemon.height') }}</dt>
                  <dd>{{ t('pokemon.metres', { n: mon.height }) }}</dd>
                </div>
                <div class="flex min-w-0 flex-col gap-0.5 @min-[17rem]:gap-1">
                  <dt class="text-[0.8125rem] font-normal text-soft @min-[17rem]:text-sm">{{ t('pokemon.weight') }}</dt>
                  <dd>{{ t('pokemon.kilograms', { n: mon.weight }) }}</dd>
                </div>
              </dl>
            </div>
          </article>

          <div v-else-if="isLoading" class="min-h-80 animate-pulse rounded-[10px] bg-panel sm:min-h-100 xl:min-h-140">
            <p class="sr-only">{{ t('common.loading') }}</p>
          </div>

          <button
            v-else type="button"
            class="press @container flex min-h-80 cursor-pointer flex-col items-center justify-between gap-4 rounded-[10px] bg-panel px-2 pt-6 pb-5 text-white sm:min-h-100 sm:pb-6.5"
            @click="picker.focus()"
          >
            <span aria-hidden="true" class="flex flex-1 items-center font-display text-[min(20rem,120cqi)] leading-[0.72]">{{ i + 1 }}</span>
            <span class="flex flex-col items-center gap-1.5 text-[min(0.875rem,15cqi)] leading-tight font-bold sm:text-[1.0625rem] lg:flex-row lg:gap-2.5">
              <Icon name="plus" :size="24" />{{ t('compare.add') }}
            </span>
          </button>
        </template>
      </div>

      <template v-if="mons.length && !failed">
        <section class="flex flex-col gap-4 sm:gap-6">
          <h2 class="font-display text-[2.875rem] sm:text-[4rem]">{{ t('compare.baseStats') }}</h2>
          <div class="grid gap-2.5 sm:gap-3.5 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1fr)]">
            <div class="flex items-center rounded-[10px] bg-panel px-4 py-4.5 sm:px-6.5 sm:py-6">
              <StatRadar :members="mons" :max="SCALE" :small="isPhone || hasSlimRadar" />
            </div>
            <div class="flex flex-col justify-between gap-5 rounded-[10px] bg-panel px-4 py-4.5 sm:gap-3.5 sm:px-6.5 sm:py-6">
              <div v-for="{ stat, ahead, lines } in bars" :key="stat" class="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                <h3 class="font-display text-[1.6875rem] sm:w-24 sm:shrink-0 sm:text-[2rem]">{{ t(`stats.${stat}`) }}</h3>
                <div class="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
                  <ul class="flex min-w-0 flex-1 flex-col gap-1 sm:gap-1.25">
                    <li
                      v-for="{ mon, value, width, isAhead, isQuiet } in lines" :key="mon.row.species"
                      class="flex items-center gap-1.75 sm:gap-3"
                      :class="isAhead ? 'font-bold' : 'font-medium'"
                    >
                      <!-- on a phone the name has a column of its own: there is no room in the bar -->
                      <span class="w-20 shrink-0 truncate text-[0.84375rem] leading-none sm:hidden" :class="{ 'text-soft': isQuiet }">{{ nameOf(mon.row) }}</span>
                      <span
                        class="w-7.5 shrink-0 text-right font-display leading-5.5 sm:w-10"
                        :class="isAhead ? 'text-[1.5625rem] text-accent sm:text-[1.875rem]' : ['text-[1.3125rem] sm:text-2xl', isQuiet && 'text-soft']"
                      >{{ value }}</span>
                      <span class="h-5.5 min-w-0 flex-1 overflow-hidden rounded-[4px] bg-ground">
                        <span
                          class="flex h-full items-center rounded-[4px] pl-2.25 text-sm leading-none whitespace-nowrap"
                          :style="{ width, background: isQuiet ? `color-mix(in srgb, ${colorOf(mon)} 48%, var(--panel))` : colorOf(mon) }"
                        ><span class="max-sm:hidden">{{ nameOf(mon.row) }}</span></span>
                      </span>
                    </li>
                  </ul>
                  <!-- who is ahead; of several that are equal nobody. The narrowest phones need the place for the bars. -->
                  <span
                    v-if="mons.length > 1"
                    class="grid size-19 shrink-0 place-items-center overflow-hidden rounded-lg max-[22.4rem]:hidden"
                    :class="{ 'bg-control [--control:var(--line)]': ahead.length > 1 }"
                    :style="ahead.length === 1 ? { background: colorOf(ahead[0]) } : null"
                  >
                    <template v-if="ahead.length === 1">
                      <GameSprite :set="spriteSet" :slug="ahead[0].row.slug" :box="64" />
                      <span class="sr-only">{{ t('compare.leads', { name: nameOf(ahead[0].row) }) }}</span>
                    </template>
                    <span v-else class="font-display text-[2rem]">{{ t('compare.tie') }}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section class="flex flex-col gap-4 sm:gap-6">
          <h2 class="font-display text-[2.875rem] sm:text-[4rem]">{{ t('compare.damageTaken') }}</h2>
          <DamageTable :game="game" :members="mons" :label="t('compare.damageTaken')" />
        </section>
      </template>
    </div>
  </div>
</template>
