<script setup>
// The part of a Pokémon page that only the five Gen 3 games have so far: evolution, where to find it, moves, training and
// catching, from the v1 data. Several roots: they are sections of the page, which spaces them and has the colours of the game.
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { loadPokemon } from '../lib/api'
import { speciesPath } from '../lib/paths'
import { obtainHints, ancestorIds } from '../lib/obtain'
import { GAMES, METHOD_ICON_NAMES } from '../data/games'
import { specialFor } from '../data/specialEncounters'
import kantoMap from '../data/maps/kanto.json'
import hoennMap from '../data/maps/hoenn.json'
import RegionMap from './RegionMap.vue'
import EvolutionTree from './EvolutionTree.vue'
import MovesTable from './MovesTable.vue'
import CatchCalculator from './CatchCalculator.vue'
import Icon from './ui/Icon.vue'

const props = defineProps({
  entry: { type: Object, required: true }, // v1 file of the species
  movedex: { type: Object, required: true }, // loadMoves() of the game
  game: { type: String, required: true },
})

const { t, te, locale } = useI18n()

const num = computed(() => new Intl.NumberFormat(locale.value))
const percent = computed(() => new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 1 }))

const version = computed(() => GAMES[props.game])

// --- encounters ---
const encList = computed(() => props.entry.encounters[props.game] ?? [])
const specialNotes = computed(() => specialFor(props.entry.id, props.game))
const region = computed(() => version.value.region)
const mapData = computed(() => (region.value === 'kanto' ? kantoMap : hoennMap))

const mapSlugIndex = computed(() => {
  const idx = new Map()
  for (const place of mapData.value.places) {
    idx.set(place.slug, place.slug)
    for (const a of place.areas ?? []) idx.set(a, place.slug)
  }
  return idx
})

const methodLabel = (m) => (te(`methods.${m}`) ? t(`methods.${m}`) : m)
const fmtMethod = (m) => {
  const lv = m.max !== m.min ? `${m.min}–${m.max}` : m.min
  return `${methodLabel(m.method)} · ${t('pokemon.where.level', { lv })} · ${percent.value.format(m.chance / 100)}`
}

const highlights = computed(() => {
  const out = {}
  for (const e of encList.value) {
    if (e.region !== region.value) continue
    const slug = mapSlugIndex.value.get(e.loc)
    if (!slug) continue
    out[slug] ??= { color: 'var(--game)', lines: [] }
    out[slug].lines.push(...e.methods.map((m) => ({ icon: METHOD_ICON_NAMES[m.method], text: fmtMethod(m) })))
  }
  return out
})

const offMapEncounters = computed(() =>
  encList.value.filter((e) => e.region !== region.value || !mapSlugIndex.value.get(e.loc)),
)

// --- how to get it when it is not wild in this game ---
// Pre-evolutions (nearest first) are fetched only when the entry has no encounter and no note of its own here.
const ancestors = ref(null) // { id, list }: `id` is the entry they belong to
const needsAncestors = computed(() => !encList.value.length && !specialNotes.value.length)
watch([() => props.entry, needsAncestors], async ([entry, need]) => {
  if (!need || ancestors.value?.id === entry.id) return
  try {
    const list = await Promise.all(ancestorIds(entry.evolution, entry.id).map(loadPokemon))
    if (props.entry.id === entry.id) ancestors.value = { id: entry.id, list }
  } catch {
    // no hints for this entry then; "not found in the wild" still shows, and the page itself is fine
  }
}, { immediate: true })

// null while the pre-evolutions load
const hints = computed(() => {
  const list = ancestors.value?.id === props.entry.id ? ancestors.value.list : null
  if (needsAncestors.value && !list) return null
  return obtainHints({ p: props.entry, version: props.game, ancestors: list ?? [], specialFor })
})
</script>

<template>
  <!-- EVOLUTION -->
  <section v-if="entry.evolution && (entry.evolution.evolvesTo.length || entry.evolution.id !== entry.id)" class="animate-fadeup rounded-2xl border border-line bg-surface-1 p-5" style="animation-delay: 160ms">
    <h2 class="eyebrow">{{ t('pokemon.sections.evolution') }}</h2>
    <div class="scrollbar-thin -mx-3.5 mt-0.5 -mb-2.5 overflow-x-auto p-3.5">
      <EvolutionTree :node="entry.evolution" :current-id="entry.id" :game="game" />
    </div>
  </section>

  <!-- ENCOUNTERS -->
  <section class="animate-fadeup rounded-2xl border border-line bg-surface-1 p-5" style="animation-delay: 200ms">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2 class="eyebrow">{{ t('pokemon.sections.where') }}</h2>
      <span class="inline-flex items-center gap-2 font-display text-base uppercase tracking-[1px] text-ink">
        <span aria-hidden="true" class="size-2 bg-game"></span>{{ version.label }}
      </span>
    </div>

    <!-- nothing of its own here: how to get it instead (evolve, trade, or nothing known) -->
    <div v-if="!encList.length && !specialNotes.length" class="mt-5 space-y-3 rounded-xl border border-dashed border-line p-6 text-center sm:p-8">
      <p class="text-sm text-ink">{{ t('pokemon.where.notWild', { game: version.label }) }}</p>
      <template v-for="h in hints ?? []" :key="h.kind">
        <i18n-t v-if="h.kind === 'evolve'" keypath="pokemon.where.evolve" tag="p" scope="global" class="text-sm text-muted text-pretty">
          <template #name>
            <RouterLink
              :to="speciesPath(game, ancestors.list.find((a) => a.id === h.fromId).name)"
              class="font-semibold text-ink underline decoration-line-strong underline-offset-2 transition-colors duration-(--dur-1) hover:decoration-dexglow"
            >{{ h.fromLabel }}</RouterLink>
          </template>
          <template #game>{{ version.label }}</template>
        </i18n-t>
        <div v-else-if="h.kind === 'trade'" class="space-y-2">
          <p class="text-sm text-muted text-pretty">{{ t('pokemon.where.trade') }}</p>
          <div class="flex flex-wrap justify-center gap-1.5">
            <RouterLink
              v-for="v in h.versions" :key="v"
              :to="speciesPath(v, entry.name)"
              replace
              :data-game="v"
              class="inline-flex h-8 items-center gap-2 rounded-lg border border-line-strong px-3 font-display text-base tracking-[1px] text-muted transition-colors duration-(--dur-1) hover:text-ink active:translate-y-px"
            ><span aria-hidden="true" class="size-2 bg-game"></span>{{ GAMES[v].label }}</RouterLink>
          </div>
        </div>
        <p v-else-if="h.kind === 'none'" class="mx-auto max-w-xl text-sm text-muted text-pretty">{{ t('pokemon.where.none') }}</p>
      </template>
    </div>

    <div v-else class="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div class="min-w-0 rounded-xl border border-line bg-bg/50 p-3">
        <RegionMap :map="mapData" :highlights="highlights" :interactive="false" />
      </div>

      <div class="scrollbar-thin max-h-130 space-y-2 overflow-y-auto pr-1">
        <div
          v-for="s in specialNotes" :key="s.note"
          class="rounded-lg border border-lens/40 bg-lens/5 p-3 text-sm"
        >
          <span class="text-xs font-semibold uppercase tracking-wider text-lens">{{ t('pokemon.where.special') }}</span>
          <p class="mt-0.5 text-muted">{{ s.note }}</p>
        </div>

        <div
          v-for="e in encList" :key="e.loc"
          class="rounded-lg border border-line bg-panel p-3"
        >
          <p class="text-sm font-semibold text-ink">
            {{ e.label }}
            <span v-if="e.region !== region" class="ml-1 text-xs font-medium text-dim">({{ t(`pokemon.region.${e.region}`) }})</span>
          </p>
          <ul class="mt-1 space-y-0.5">
            <li v-for="m in e.methods" :key="m.method" class="flex items-center gap-1 text-xs text-muted">
              <Icon v-if="METHOD_ICON_NAMES[m.method]" :name="METHOD_ICON_NAMES[m.method]" class="text-dim" />
              {{ fmtMethod(m) }}
            </li>
          </ul>
        </div>
      </div>
    </div>
    <p v-if="offMapEncounters.length && encList.length" class="mt-2 text-[11px] text-dim">
      {{ t('pokemon.where.offMap', { map: t(`pokemon.region.${region}`) }) }}
    </p>
  </section>

  <!-- MOVES -->
  <section class="animate-fadeup rounded-2xl border border-line bg-surface-1 p-5" style="animation-delay: 240ms">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 class="eyebrow">{{ t('pokemon.sections.moves') }}</h2>
      <span class="inline-flex items-center gap-2 font-display text-base uppercase tracking-[1px] text-ink">
        <span aria-hidden="true" class="size-2 bg-game"></span>{{ version.label }}
      </span>
    </div>
    <MovesTable :moves="entry.moves" :movedex="movedex" :version-group="version.vg" />
  </section>

  <!-- TRAINING / BREEDING -->
  <section class="animate-fadeup rounded-2xl border border-line bg-surface-1 p-5" style="animation-delay: 280ms">
    <h2 class="eyebrow">{{ t('pokemon.sections.training') }}</h2>
    <dl class="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-4">
      <div>
        <dt class="eyebrow">{{ t('pokemon.training.catchRate') }}</dt>
        <dd class="mt-0.5 text-ink"><span class="num">{{ entry.training.catchRate }}</span> <span class="text-xs text-dim">/ 255</span></dd>
      </div>
      <div><dt class="eyebrow">{{ t('pokemon.training.baseExp') }}</dt><dd class="num mt-0.5 text-ink">{{ entry.baseExp ?? '—' }}</dd></div>
      <div><dt class="eyebrow">{{ t('pokemon.training.growth') }}</dt><dd class="mt-0.5 text-ink">{{ entry.training.growthRate }}</dd></div>
      <div><dt class="eyebrow">{{ t('pokemon.training.happiness') }}</dt><dd class="num mt-0.5 text-ink">{{ entry.training.baseHappiness }}</dd></div>
      <div>
        <dt class="eyebrow">{{ t('pokemon.training.evYield') }}</dt>
        <dd class="mt-0.5 text-ink">{{ Object.entries(entry.training.evYield).map(([k, v]) => `${v} ${t(`stats.${k}`)}`).join(', ') || '—' }}</dd>
      </div>
      <div>
        <dt class="eyebrow">{{ t('pokemon.training.gender') }}</dt>
        <dd class="mt-0.5 flex flex-wrap gap-x-3 text-ink">
          <template v-if="entry.training.genderFemale === null">{{ t('pokemon.training.genderless') }}</template>
          <template v-else>
            <span class="text-spec">{{ t('pokemon.training.male') }} <span class="num">{{ percent.format((100 - entry.training.genderFemale) / 100) }}</span></span>
            <span class="text-type-psychic">{{ t('pokemon.training.female') }} <span class="num">{{ percent.format(entry.training.genderFemale / 100) }}</span></span>
          </template>
        </dd>
      </div>
      <div><dt class="eyebrow">{{ t('pokemon.training.eggGroups') }}</dt><dd class="mt-0.5 text-ink">{{ entry.training.eggGroups.join(', ') || '—' }}</dd></div>
      <div><dt class="eyebrow">{{ t('pokemon.training.hatchSteps') }}</dt><dd class="num mt-0.5 text-ink">~{{ num.format(entry.training.hatchSteps) }}</dd></div>
    </dl>

    <div class="mt-6 border-t border-line pt-5">
      <h3 class="mb-4 text-sm font-semibold text-ink">{{ t('pokemon.sections.catch') }}</h3>
      <CatchCalculator :catch-rate="entry.training.catchRate" :types="entry.types" />
    </div>
  </section>
</template>
