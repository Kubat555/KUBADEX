<script setup>
import { computed, ref, shallowRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import porygon2 from '../assets/shell/porygon2.webp'
import { loadRows } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { dexList, eraRows } from '../lib/gameDex'
import { nameOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { lineEm, wordEm } from '../lib/titleSize'
import { defenseProfile, knownAbilities } from '../lib/typeChart'
import { GAMES } from '../data/games'
import { TRAINER_BOXES } from '../data/trainerBoxes'
import bosses from '../data/bosses.json'
import { FONT_SCALE, useIsPhone, useWidth } from '../composables/useWidth'
import BossTile from '../components/BossTile.vue'
import GameCovers from '../components/GameCovers.vue'
import TrainerSprite from '../components/TrainerSprite.vue'
import TypeBadge from '../components/TypeBadge.vue'
import Band from '../components/ui/Band.vue'
import Btn from '../components/ui/Btn.vue'
import EmptyState from '../components/ui/EmptyState.vue'

const props = defineProps({ game: { type: String, required: true } })

const { t } = useI18n()

// The rosters are a part of the page. Colours, sprites and what to bring come with the rows.
const allRows = shallowRef(null) // loadRows()
const loading = ref(false)
const failed = ref(false)
async function load() {
  loading.value = true
  try {
    allRows.value = await loadRows()
    failed.value = false
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
load()

/** species → its row in the game */
const rowById = computed(() => new Map(
  allRows.value && dexList(eraRows(allRows.value, props.game), props.game, null).map(({ number, row }) => [number, row]),
))
const spriteSet = computed(() => cartridge(props.game).spriteSet)

/** types that hit the most of this boss's team super-effectively */
function bringTypes(team) {
  const score = {}
  for (const { id } of team) {
    const row = rowById.value.get(id)
    if (!row) continue
    const profile = defenseProfile(row.types, undefined, knownAbilities(id))
    for (const [atk, mult] of Object.entries(profile))
      if (mult >= 2) score[atk] = (score[atk] ?? 0) + (mult === 4 ? 1.5 : 1)
  }
  return Object.entries(score)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .filter(([, s]) => s >= Math.min(2, team.length))
    .map(([t]) => t)
}

/** All battles in order. A link of the team is the old address by number until the names of the addresses are loaded. */
const list = computed(() => bosses[GAMES[props.game].vg].map((boss, i) => ({
  ...boss,
  number: i + 1,
  bring: bringTypes(boss.team),
  // "Tate" and "& Liza"
  label: boss.name.replace('& ', '&\u00a0'),
  // Blue has a mixed team: `normal` is only the grey of his band, not his type
  facts: [boss.city, boss.badge, !boss.isMixed && t(`types.${boss.specialty}`)].filter(Boolean),
  team: boss.team.map(({ id, name, level }) => {
    const row = rowById.value.get(id) ?? null
    return { row, level, name: row ? nameOf(row) : name, to: row ? pokemonPath(props.game, row) : `/pokemon/${id}?game=${props.game}` }
  }),
})))
const gyms = computed(() => list.value.filter((b) => b.title.startsWith('Gym')))
const eliteFour = computed(() => list.value.filter((b) => b.title === 'Elite Four'))
const champion = computed(() => list.value.find((b) => b.title === 'Champion'))

/** "Levels 12 to 46", with the place if it is given */
function levelsOf(group, place) {
  const levels = group.flatMap(({ team }) => team.map(({ level }) => level))
  return t(place ? 'bosses.placeLevels' : 'bosses.levels', { place, min: Math.min(...levels), max: Math.max(...levels) })
}

// --- sizes: a sprite is drawn in whole pixels, so its scale depends on the width of its tile ---

const content = useTemplateRef('content')
const width = useWidth(content)
const isPhone = useIsPhone()
// 1280px less the margins and the scroll bar of Windows are 1137px
const isWide = computed(() => width.value >= 1136 * FONT_SCALE)

const tileWidth = (n, all, gap = 10) => (all - (n - 1) * gap) / n
/** ×1 to ×`most`; a frame may stick out of the tile by 6px at both sides, there it is nearly always empty. */
const scaleFor = (px, most) => Math.min(most, Math.max(1, Math.floor(px / 58)))

/**
 * A gym strip has its team beside it on a wide screen, below it on others. Beside a team it is 610px wide, or as wide as five
 * sprites in ×2 leave it: their tiles need 116px each.
 */
const TEAM_OF_FIVE = 5 * 116 + 4 * 10
const stripWidth = computed(() => (isWide.value ? Math.min(610 * FONT_SCALE, width.value - 10 - TEAM_OF_FIVE) : width.value))
/** Too narrow for its words in one line, unless number, figure and plates stand closer. */
const isTight = computed(() => stripWidth.value < 608 * FONT_SCALE)

/** The tiles of a gym team: `columns` of the grid, and for each tile its span, scale and size. */
function gymTiles(n) {
  const all = isWide.value ? width.value - stripWidth.value - 10 : width.value
  const scale = scaleFor(tileWidth(n, all, isPhone.value ? 8 : 10), 2)
  const look = { span: 1, scale, size: scale === 1 ? (n > 3 ? 19 : 23) : 25, height: scale === 1 ? 112 : isWide.value ? 212 : 188 }
  if (scale === 2 || n < 5) return { columns: n, tiles: Array(n).fill(look) }
  // three, then the two strongest twice as large
  const small = scaleFor(tileWidth(3, all, 8), 2)
  return {
    columns: 6,
    tiles: [
      ...Array(n - 2).fill({ span: 2, scale: small, size: small === 1 ? 19 : 25, height: small === 1 ? 112 : 188 }),
      ...Array(2).fill({ span: 3, scale: 2, size: 25, height: 188 }),
    ],
  }
}

/** Four of the team, and the last and strongest one across the whole width. */
const eliteTiles = computed(() => {
  if (isPhone.value) return { columns: 4, tile: { scale: 1, size: 19, height: 112 }, ace: { scale: 3, size: 48, height: 256, isWide: true } }
  return { columns: 2, tile: { scale: 2, size: 25, height: 188 }, ace: { scale: 3, size: 38, height: 270 } }
})

const championTiles = computed(() => {
  const columns = isPhone.value ? 2 : isWide.value ? 6 : 3
  const scale = scaleFor(tileWidth(columns, width.value, isPhone.value ? 8 : 10), isPhone.value ? 2 : 3)
  return { columns, tile: scale === 3 ? { scale, size: 34, height: 262 } : { scale, size: isPhone.value ? 25 : 30, height: isPhone.value ? 188 : 220 } }
})

const figureWidth = ({ sprite }) => TRAINER_BOXES[sprite][1] - TRAINER_BOXES[sprite][0] + 1
const figureHeight = ({ sprite }) => TRAINER_BOXES[sprite][3] - TRAINER_BOXES[sprite][2] + 1
// a wide figure in ×4 would hide the number behind it, in a narrow poster every one
const isNarrowPoster = computed(() => isWide.value && tileWidth(4, width.value, 14) < 300)
const eliteScale = (boss) => (isPhone.value || isNarrowPoster.value || figureWidth(boss) > 48 ? 3 : 4)
const championScale = computed(() => (isPhone.value ? (width.value < 330 ? 3 : 4) : isWide.value ? 7 : 5))
const typeColor = (type) => `var(--color-type-${type})`
</script>

<template>
  <div>
    <Band
      :title="t('nav.bosses')"
      art="metagross"
      art-class="art-bosses"
    >
      <span class="sm:hidden">{{ t('bosses.leadShort') }}</span>
      <span class="block max-w-80 max-sm:hidden md:max-lg:max-w-none xl:max-w-85">{{ t('bosses.lead', { game: GAMES[game].label }) }}</span>
      <template #side><GameCovers :game="game" /></template>
    </Band>

    <div class="wrap pt-6.5 pb-7 sm:pt-14 sm:pb-16">
      <div ref="content" />

      <div v-if="failed" class="on-panel mb-8 rounded-[10px]">
        <EmptyState :title="t('errors.loadFailed')" :hint="t('errors.loadFailedHint')">
          <template #picture><img :src="porygon2" alt="" width="128" height="128" class="pixelated" /></template>
          <template #actions><Btn primary :disabled="loading" :aria-busy="loading" @click="load">{{ t('common.retry') }}</Btn></template>
        </EmptyState>
      </div>

      <!-- GYMS -->
      <div class="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div class="@container min-w-0 grow basis-50">
          <h2 class="title-fit font-display whitespace-nowrap [--max:3.25rem] sm:[--max:5rem]" :style="{ '--em': lineEm(t('bosses.gyms')) }">{{ t('bosses.gyms') }}</h2>
        </div>
        <p class="text-sm text-soft sm:text-lg">{{ levelsOf(gyms) }}</p>
      </div>
      <div class="mt-3.5 flex flex-col gap-3.5 sm:mt-7">
        <section
          v-for="boss in gyms"
          :key="boss.name"
          class="grid gap-2 sm:gap-2.5"
          :style="{ gridTemplateColumns: isWide ? `${stripWidth}px minmax(0, 1fr)` : 'minmax(0, 1fr)' }"
        >
          <div class="strip on-tile" :class="{ 'is-tight': isTight }" :style="{ '--tile': typeColor(boss.specialty) }">
            <span class="number font-display">{{ boss.number }}</span>
            <div class="words @container">
              <h3 class="title-fit font-display sm:whitespace-nowrap" :style="{ '--em': isPhone ? wordEm(boss.label) : lineEm(boss.label) }">{{ boss.label }}</h3>
              <p class="facts font-semibold"><span v-for="fact in boss.facts" :key="fact">{{ fact }}</span></p>
              <p v-if="boss.note && !isPhone" class="max-w-75 text-sm leading-[1.35] font-medium">{{ boss.note }}</p>
              <p v-if="!isPhone" class="bring"><template v-if="boss.bring.length">{{ t('bosses.bring') }} <span class="chips" :class="{ 'is-many': boss.bring.length > 3 }"><TypeBadge v-for="type in boss.bring" :key="type" :type size="sm" /></span></template></p>
            </div>
            <TrainerSprite :name="boss.sprite" :scale="3" class="figure" />
            <template v-if="isPhone">
              <p v-if="boss.note" class="below text-sm leading-[1.4] font-medium">{{ boss.note }}</p>
              <p class="below bring"><template v-if="boss.bring.length">{{ t('bosses.bring') }} <span class="chips" :class="{ 'is-many': boss.bring.length > 3 }"><TypeBadge v-for="type in boss.bring" :key="type" :type size="sm" /></span></template></p>
            </template>
          </div>
          <div
            v-for="look in [gymTiles(boss.team.length)]"
            :key="look.columns"
            class="grid gap-2 sm:gap-2.5"
            :style="{ gridTemplateColumns: `repeat(${look.columns}, minmax(0, 1fr))` }"
          >
            <BossTile
              v-for="(mon, i) in boss.team"
              :key="i"
              v-bind="mon"
              :sprite-set="spriteSet"
              :scale="look.tiles[i].scale"
              :size="look.tiles[i].size"
              :height="look.tiles[i].height"
              :style="{ gridColumn: `span ${look.tiles[i].span}` }"
            />
          </div>
        </section>
      </div>

      <!-- ELITE FOUR -->
      <div class="mt-9 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 sm:mt-16">
        <div class="@container min-w-0 grow basis-50">
          <h2 class="title-fit font-display whitespace-nowrap [--max:3.25rem] sm:[--max:5rem]" :style="{ '--em': lineEm(t('bosses.role.eliteFour')) }">{{ t('bosses.role.eliteFour') }}</h2>
        </div>
        <p class="text-sm text-soft sm:text-lg">{{ levelsOf(eliteFour, isPhone ? null : eliteFour[0].city) }}</p>
      </div>
      <div class="mt-3.5 grid gap-3.5 sm:mt-7" :style="{ gridTemplateColumns: `repeat(${isPhone ? 1 : isWide ? 4 : 2}, minmax(0, 1fr))` }">
        <!-- the posters in one line are equally high -->
        <section v-for="boss in eliteFour" :key="boss.name" class="row-span-2 grid min-w-0 grid-rows-subgrid gap-2 sm:gap-2.5">
          <div class="on-tile is-elite" :class="isPhone ? 'strip' : 'poster'" :style="{ '--tile': typeColor(boss.specialty) }">
            <span class="number font-display">{{ boss.number }}</span>
            <div class="words @container">
              <h3 class="title-fit font-display whitespace-nowrap" :style="{ '--em': lineEm(boss.name) }">{{ boss.name }}</h3>
              <p class="facts font-semibold"><span v-for="fact in isPhone ? boss.facts : boss.facts.slice(-1)" :key="fact">{{ fact }}</span></p>
            </div>
            <TrainerSprite :name="boss.sprite" :scale="eliteScale(boss)" class="figure" />
            <p class="below bring"><template v-if="boss.bring.length">{{ t('bosses.bring') }} <span class="chips" :class="{ 'is-many': boss.bring.length > 3 }"><TypeBadge v-for="type in boss.bring" :key="type" :type size="sm" /></span></template></p>
          </div>
          <div class="grid gap-2 sm:gap-2.5" :style="{ gridTemplateColumns: `repeat(${eliteTiles.columns}, minmax(0, 1fr))` }">
            <BossTile
              v-for="(mon, i) in boss.team"
              :key="i"
              v-bind="{ ...mon, ...(i === boss.team.length - 1 ? eliteTiles.ace : eliteTiles.tile) }"
              :sprite-set="spriteSet"
              :style="{ gridColumn: i === boss.team.length - 1 ? '1 / -1' : null }"
            />
          </div>
        </section>
      </div>
    </div>

    <!-- CHAMPION -->
    <section
      class="champion on-stripes overflow-hidden"
      :style="{ '--field': typeColor(champion.specialty), '--stripe': `color-mix(in srgb, ${typeColor(champion.specialty)} 92%, black)` }"
    >
      <div class="wrap flex flex-col gap-2.5 pt-7 pb-7 sm:gap-0 sm:pt-14 sm:pb-16">
        <!-- on a phone the head of the figure is just under the name -->
        <div class="hero" :style="{ minHeight: isPhone ? `${figureHeight(champion) * championScale + 84 * FONT_SCALE}px` : null }">
          <div class="words @container">
            <p v-if="!isPhone" class="text-[1.375rem] leading-tight font-bold">{{ [t('bosses.role.champion'), ...champion.facts].join(', ') }}</p>
            <h3 class="title-fit font-display whitespace-nowrap" :style="{ '--em': lineEm(champion.name) }">{{ champion.name }}</h3>
            <p v-if="isPhone" class="facts font-semibold"><span>{{ t('bosses.role.champion') }}</span><span v-for="fact in champion.facts" :key="fact">{{ fact }}</span></p>
            <div v-else class="flex flex-wrap items-center gap-x-6 gap-y-3">
              <p class="bring is-large"><template v-if="champion.bring.length">{{ t('bosses.bring') }} <span class="chips"><TypeBadge v-for="type in champion.bring" :key="type" :type /></span></template></p>
              <p v-if="champion.note" class="max-w-125 text-base leading-[1.45] font-medium text-pretty">{{ champion.note }}</p>
            </div>
          </div>
          <TrainerSprite :name="champion.sprite" :scale="championScale" class="figure" />
        </div>
        <template v-if="isPhone">
          <p class="bring is-large self-start"><template v-if="champion.bring.length">{{ t('bosses.bring') }} <span class="chips" :class="{ 'is-many': champion.bring.length > 3 }"><TypeBadge v-for="type in champion.bring" :key="type" :type :size="champion.bring.length > 3 ? 'sm' : 'md'" /></span></template></p>
          <p v-if="champion.note" class="pb-1 text-[0.9375rem] leading-[1.45] font-medium">{{ champion.note }}</p>
        </template>
        <div class="grid gap-2 sm:gap-2.5" :style="{ gridTemplateColumns: `repeat(${championTiles.columns}, minmax(0, 1fr))` }">
          <BossTile v-for="(mon, i) in champion.team" :key="i" v-bind="{ ...mon, ...championTiles.tile }" :sprite-set="spriteSet" is-shade />
        </div>
      </div>
    </section>
  </div>
</template>

<style>
/* The place of the picture in the band, counted from the edges of the `wrap`. */
.art-bosses {
  top: -1.375rem; right: -4rem; width: 13.5rem;
  @media (width < 374px) { right: -5rem; width: 58vw; }
  @media (width < 352px) { right: -5.625rem; }
  @media (width >= 40rem) { top: -1.25rem; right: -0.25rem; width: 15rem; }
  @media (width >= 48rem) { right: 0.25rem; width: 17rem; }
  @media (width >= 64rem) { top: -0.5rem; right: 28.25rem; width: 14.5rem; }
  @media (width >= 80rem) { top: -1.5rem; right: 29.75rem; width: 24rem; }
  @media (width >= 90rem) { top: -3.875rem; right: 31.375rem; width: 26.5rem; }
}
</style>

<style scoped>
.bring {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  width: fit-content;
  min-height: 2.6875rem; /* the place is taken before the types are there */
  font-size: 0.875rem;
  font-weight: 700;
}
.bring:not(:empty):has(.chips) { padding: 0.4375rem 0.4375rem 0.4375rem 0.75rem; border-radius: 8px; background: var(--ground); --badge-ring: transparent; }
.bring.is-large { min-height: 3.5rem; font-size: 1rem; }
.bring.is-large:has(.chips) { padding: 0.625rem 0.625rem 0.625rem 1rem; }
.chips { display: flex; flex-wrap: wrap; gap: 0.3125rem; }
.is-many { gap: 0.25rem; }
.is-many > * { padding-inline: 0.4375rem; }

/* A strip as on a phone: number, name and place under each other, the figure at the right, the rest below. */
.strip { position: relative; overflow: hidden; border-radius: 8px; }
.number { color: black; } /* the ground of the game would be too close to the colours of Fighting and Poison */
.is-elite .number { color: color-mix(in srgb, var(--tile) 40%, white); }
.facts { display: flex; flex-direction: column; font-size: min(0.90625rem, max(14cqi, 11px)); line-height: 1.4; }

@media (width < 40rem) {
  .strip {
    display: grid;
    grid-template: 'number figure' auto 'words figure' 1fr / minmax(0, 1fr) auto;
    row-gap: 0.5625rem;
    padding: 0.875rem 0.625rem 0.625rem;
  }
  .strip .number { grid-area: number; font-size: 3.875rem; line-height: 0.76; }
  .strip .words { grid-area: words; display: flex; min-width: 0; flex-direction: column; gap: 0.5625rem; }
  .strip h3 { --max: 3.5rem; line-height: 0.84; }
  .strip .figure { grid-area: figure; align-self: end; }
  .strip .below { grid-column: 1 / -1; }

  .hero { position: relative; display: flex; flex-direction: column; }
  .hero .words { display: flex; flex-direction: column; gap: 1rem; }
  .hero h3 { --max: 7.125rem; position: relative; z-index: 1; line-height: 0.8; }
  .hero .facts { position: relative; z-index: 1; font-size: min(1rem, 5cqi); line-height: 1.45; }
  .hero .figure { position: absolute; right: 0; bottom: 0; }
}
/* Small phones: no type stands alone in a second line. Four of them move closer, then stand two and two. */
@media (width < 23rem) {
  .is-many { gap: 0.1875rem; }
  .is-many > * { padding-inline: 0.3125rem; }
}
@media (width < 22rem) {
  .strip .chips > *, .is-many > * { padding-inline: 0.4375rem; }
}
/* With a very large font not even two fit beside each other: there they wrap as they can. */
@media (width >= 17rem) and (width < 22rem) {
  .is-many { display: grid; grid-template-columns: repeat(2, auto); }
}

@media (width >= 40rem) {
  .strip { display: flex; min-height: 212px; align-items: center; gap: 0 10px; }
  .strip .number { width: 116px; flex: none; padding-bottom: 14px; text-align: center; font-size: min(12.5rem, 200px); line-height: 0.72; }
  .strip .words { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 0.625rem; padding-block: 0.75rem; }
  .strip h3 { --max: 5.625rem; line-height: 0.8; }
  .strip .figure { align-self: flex-end; margin: 0 16px 8px 0; }
  .facts { display: block; font-size: 1rem; line-height: 1.35; text-wrap: balance; }
  /* two lines break after a comma, not inside "Knuckle Badge", and leave no word alone */
  .facts > span { white-space: nowrap; }
  .facts > span:not(:last-child)::after { content: ', '; white-space: normal; }

  /* A narrow strip: everything a little closer, so that the words still stand in one line. */
  .is-tight { column-gap: 4px; }
  .is-tight .number { width: 96px; }
  .is-tight .figure { margin-right: 8px; }
  .is-tight .facts { font-size: 0.9375rem; }
  .is-tight .bring { gap: 0.5rem; }
  .is-tight .chips > * { padding-inline: 0.5625rem; }
  .is-tight .is-many { gap: 0.1875rem; }
  .is-tight .is-many > * { padding-inline: 0.3125rem; }
  /* beside Tate & Liza four types have no room in one line: two and two, not three and one */
  @container (width < 16.25rem) {
    .strip .is-many { display: grid; grid-template-columns: repeat(2, auto); }
  }

  /* A poster: the name on top, the figure in front of the number. */
  .poster { position: relative; container-type: inline-size; display: flex; min-height: 420px; flex-direction: column; overflow: hidden; border-radius: 8px; padding: 20px 8px 8px; }
  .poster .words { order: -1; display: flex; flex-direction: column; gap: 0.75rem; padding-inline: 12px; }
  .poster .bring { gap: 0.5rem; }
  .poster .is-many { gap: 0.1875rem; }
  .poster .is-many > * { padding-inline: 0.375rem; }
  @container (width < 18.5rem) {
    .poster .chips > * { padding-inline: 0.5625rem; }
    .poster .is-many { display: grid; grid-template-columns: repeat(2, auto); }
  }
  .poster h3 { --max: 6.5rem; line-height: 0.8; }
  .poster .number { position: absolute; top: 9.25rem; left: 16px; font-size: 11.125rem; line-height: 0.8; letter-spacing: -0.03em; }
  .poster .figure { position: relative; margin: auto 10px 12px auto; }

  .hero { display: flex; align-items: flex-end; justify-content: space-between; gap: 20px; }
  .hero .words { display: flex; min-width: 0; flex: 1; flex-direction: column; align-items: flex-start; gap: 22px; padding-bottom: 34px; }
  .hero h3 { --max: 18.125rem; margin-left: -6px; line-height: 0.76; }
}
</style>
