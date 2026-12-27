<script setup>
// "Who's that Pokémon?": the Pokémon of the day first, then endless bonus rounds. Always the 386 Pokémon of Generations
// I–III, whatever the game: the same one for everybody on a given day.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { loadEntry, loadRows } from '../lib/api'
import { eraRows, pickRow } from '../lib/gameDex'
import { nameOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { isGuessCorrect, normalize } from '../lib/search'
import { readJSON, writeJSON } from '../lib/storage'
import TypeBadge from './TypeBadge.vue'
import Icon from './ui/Icon.vue'
import Skeleton from './ui/Skeleton.vue'

// the game that the answer opens in
const props = defineProps({ game: { type: String, required: true } })

const { t } = useI18n()

const MEDIA = `${import.meta.env.BASE_URL}media/v2/`

const rows = shallowRef(null) // of loadRows()
const pool = shallowRef([])
const failed = ref(false)
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    rows.value = await loadRows()
    // the types are those of Generation III; Ruby has all 386 Pokémon
    pool.value = eraRows(rows.value, 'ruby').filter(({ isDefault }) => isDefault)
    failed.value = false
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)

// Today's result is saved per day (localStorage `wtp-daily`), the streak across days (`wtp-streak`), and the bonus
// round for the tab session (sessionStorage `wtp-bonus`): leaving an unfinished round and coming back continues it,
// so walking away from a hard one is no way around the streak.
const count = (v) => (Number.isInteger(v) && v > 0 ? v : 0)
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`

function readDaily(date) {
  const saved = readJSON('wtp-daily', null)
  if (saved?.date !== date) return { solved: false, gaveUp: false, misses: 0 }
  return { solved: saved.solved === true, gaveUp: saved.gaveUp === true, misses: count(saved.misses) }
}

function readBonus() {
  const b = readJSON('wtp-bonus', null, 'session')
  if (!count(b?.id) || !count(b?.round)) return null
  return { id: b.id, round: b.round, misses: count(b.misses), solved: b.solved === true, gaveUp: b.gaveUp === true }
}

const today = ref(new Date())
const dateKey = computed(() => dayKey(today.value))
const daily = ref(readDaily(dateKey.value)) // { solved, gaveUp, misses } of today's pick
const bonus = ref(readBonus()) // { id, round, misses, solved, gaveUp } or null
const streak = ref(count(readJSON('wtp-streak', 0)))

// the same pick for everyone on a given day
const dailyId = computed(() => {
  const n = pool.value.length
  const d = today.value
  return n ? pool.value[(d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate()) % n].id : null
})

function saveBonus(b) {
  bonus.value = b
  writeJSON('wtp-bonus', b, 'session')
}

// A bonus round only follows a revealed daily pick. One left from an earlier day gives way to the new day's pick.
function dropStaleBonus() {
  if (bonus.value && !daily.value.solved && !daily.value.gaveUp) saveBonus(null)
}
dropStaleBonus()

// a bonus round restored from the session must name a real entry, or the quiz would stay hidden
watch(pool, (list) => {
  if (bonus.value && !list.some((p) => p.id === bonus.value.id)) saveBonus(null)
})

const guess = ref('')
const wrongShake = ref(0) // increments to retrigger the shake animation
const guessMsg = ref('') // i18n key of the answer to the last wrong guess, so it follows a language switch

function clearGuess() {
  guess.value = ''
  guessMsg.value = ''
  wrongShake.value = 0
}

// a tab left open and shown again on a later day moves on to that day's pick
function checkDay() {
  const now = new Date()
  if (document.hidden || dayKey(now) === dateKey.value) return
  today.value = now
  daily.value = readDaily(dateKey.value)
  dropStaleBonus()
  clearGuess()
}
onMounted(() => document.addEventListener('visibilitychange', checkDay))
onBeforeUnmount(() => document.removeEventListener('visibilitychange', checkDay))

// the round on screen: the bonus round when there is one, else today's pick
const puzzle = computed(() => bonus.value ?? { id: dailyId.value, ...daily.value })
const featured = computed(() => pool.value.find((p) => p.id === puzzle.value.id))
const solved = computed(() => puzzle.value.solved)
const gaveUp = computed(() => puzzle.value.gaveUp)
const misses = computed(() => puzzle.value.misses)
const revealed = computed(() => solved.value || gaveUp.value)

// The page of the answer in the player's game, or in National if the game does not have it.
const answerPath = computed(() => {
  const { row, notInGame } = pickRow(rows.value, props.game, featured.value.speciesSlug)
  return row ? pokemonPath(props.game, row) : pokemonPath('national', notInGame)
})

// The category ("Mouse Pokémon") is only in the file of the entry: loaded when it is about to be shown, left out if it fails.
const genus = ref('')
watch(
  () => (featured.value && (revealed.value || misses.value >= 2) ? featured.value.slug : null),
  async (slug, _, onCleanup) => {
    let isCurrent = true
    onCleanup(() => { isCurrent = false })
    genus.value = ''
    if (!slug) return
    const entry = await loadEntry(slug).catch(() => null)
    if (isCurrent) genus.value = entry?.genus.en ?? ''
  },
  { immediate: true },
)

function updatePuzzle(patch) {
  if (bonus.value) {
    saveBonus({ ...bonus.value, ...patch })
  } else {
    daily.value = { ...daily.value, ...patch }
    writeJSON('wtp-daily', { date: dateKey.value, ...daily.value })
  }
}

function setStreak(n) {
  streak.value = n
  writeJSON('wtp-streak', n)
}

function submitGuess() {
  if (!normalize(guess.value) || !featured.value) return
  if (isGuessCorrect(guess.value, featured.value)) {
    guessMsg.value = ''
    updatePuzzle({ solved: true })
    setStreak(streak.value + 1)
    playCry()
    return
  }
  const known = pool.value.some((p) => isGuessCorrect(guess.value, p))
  guessMsg.value = known ? 'wtp.wrong' : 'wtp.unknown'
  updatePuzzle({ misses: misses.value + 1 })
  wrongShake.value++
  guess.value = ''
}

function giveUp() {
  guessMsg.value = ''
  updatePuzzle({ gaveUp: true })
  setStreak(0)
}

function playAgain() {
  const others = pool.value.filter((p) => p.id !== puzzle.value.id)
  const next = others[Math.floor(Math.random() * others.length)]
  saveBonus({ id: next.id, round: (bonus.value?.round ?? 0) + 1, misses: 0, solved: false, gaveUp: false })
  clearGuess()
}

const crying = ref(false)
function playCry() {
  const audio = new Audio(`${MEDIA}cries/legacy/${featured.value.id}.mp3`)
  crying.value = true
  audio.addEventListener('ended', () => (crying.value = false))
  audio.addEventListener('error', () => (crying.value = false))
  audio.play().catch(() => (crying.value = false))
}
</script>

<template>
  <div class="relative flex min-w-0 items-center gap-3 rounded-xl border border-line bg-bg p-3 shadow-[inset_0_2px_12px_rgb(0_0_0/0.55)] sm:gap-4">
    <!-- the streak sits in the screen's corner like a game HUD, so the caption next to the art stays one line -->
    <p
      v-if="streak >= 2"
      class="absolute top-2 left-2 z-10 inline-flex items-center gap-0.5 rounded bg-bg/85 px-1 text-type-electric"
      :title="t('wtp.streak', { n: streak })"
    >
      <Icon name="flame" />
      <span class="num text-xs" aria-hidden="true">×{{ streak }}</span>
      <span class="sr-only">{{ t('wtp.streak', { n: streak }) }}</span>
    </p>
    <component
      :is="featured && revealed ? 'router-link' : 'div'"
      :to="featured && revealed ? answerPath : undefined"
      :tabindex="featured && revealed ? -1 : undefined"
      class="group grid size-20 shrink-0 place-items-center sm:size-28"
    >
      <img
        v-if="featured"
        :src="`${MEDIA}art/${featured.slug}.avif`"
        :alt="revealed ? nameOf(featured) : '???'"
        class="size-full object-contain drop-shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition-[scale,filter] duration-(--dur-4)"
        :class="revealed ? 'group-hover:scale-110' : 'brightness-0 invert'"
        draggable="false"
      />
      <Skeleton v-else-if="!failed" :w="56" :h="56" rounded="50%" />
    </component>

    <!-- Fixed sizes keep the card from jumping between loading, quiz and answer: a phone gives the column
         the answer's height (88px, sprite 80px), wider screens a fixed width next to the 112px art. -->
    <div class="flex min-h-22 min-w-0 flex-1 flex-col justify-center sm:min-h-0 sm:w-56 sm:flex-none">
      <p
        class="font-display text-base leading-5 uppercase"
        :class="!revealed ? 'text-lens' : solved ? 'text-good' : 'text-dim'"
      >{{ !revealed ? t('wtp.title') : solved ? t('wtp.solved') : t('wtp.gaveUp') }}</p>

      <template v-if="failed">
        <p class="mt-1 text-xs text-muted">{{ t('errors.loadFailed') }}</p>
        <button
          type="button"
          :disabled="loading"
          :aria-busy="loading"
          class="mt-1.5 h-8 self-start rounded-lg border border-line-strong px-2.5 font-display text-base text-ink uppercase transition-colors duration-(--dur-1) hover:border-dexglow active:translate-y-px disabled:opacity-60"
          @click="load"
        >{{ t('common.retry') }}</button>
      </template>

      <!-- the Pokémon are still loading -->
      <Skeleton v-else-if="!featured" :h="40" :rounded="8" class="mt-1.5" />

      <!-- unsolved: the quiz -->
      <template v-else-if="!revealed">
        <form :key="wrongShake" class="mt-1.5 flex gap-1.5" :class="wrongShake ? 'shake' : ''" @submit.prevent="submitGuess">
          <input
            v-model="guess"
            type="text"
            autocomplete="off"
            :aria-label="t('wtp.guessLabel')"
            :placeholder="t('wtp.placeholder')"
            class="h-10 w-full min-w-0 rounded-lg border border-line-strong bg-surface-1 px-2.5 text-base text-ink placeholder:text-dim focus:border-lens sm:text-sm"
          />
          <button
            type="submit"
            class="h-10 shrink-0 rounded-lg border border-lens/50 px-3 font-display text-base uppercase tracking-[1px] text-lens transition-colors duration-(--dur-1) hover:bg-lens/10 active:translate-y-px"
          >{{ t('wtp.submit') }}</button>
        </form>
        <p v-if="guessMsg" :key="`msg-${wrongShake}`" role="alert" class="mt-1 text-xs text-bad">{{ t(guessMsg) }}</p>
        <p v-else-if="!misses" class="mt-1 text-xs text-dim">{{ t('wtp.range') }}</p>
        <div v-if="misses >= 1" class="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
          <span class="eyebrow">{{ t('wtp.hint') }}</span>
          <TypeBadge v-for="type in featured.types" :key="type" :type="type" size="sm" />
          <span v-if="misses >= 2" class="truncate text-xs text-muted">{{ genus }}</span>
        </div>
        <button
          v-if="misses >= 3"
          type="button"
          class="mt-1.5 self-start text-xs text-muted underline decoration-line2 hover:text-ink"
          @click="giveUp"
        >{{ t('wtp.giveUp') }}</button>
      </template>

      <!-- revealed -->
      <template v-else>
        <RouterLink
          :to="answerPath"
          class="block truncate font-display text-2xl leading-7 text-ink transition-colors duration-(--dur-1) hover:text-dexglow"
        >{{ nameOf(featured) }}<span v-if="solved">!</span></RouterLink>
        <div class="mt-1 hidden min-w-0 items-center gap-1.5 sm:flex">
          <TypeBadge v-for="type in featured.types" :key="type" :type="type" size="sm" />
          <span class="truncate text-xs text-muted">{{ genus }}</span>
        </div>
        <!-- a phone shows the cry button as the speaker icon alone, so both buttons fit one row from 360px -->
        <div class="mt-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            class="inline-flex size-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border font-display text-base uppercase transition-colors duration-(--dur-1) active:translate-y-px sm:w-auto sm:px-2.5"
            :class="crying ? 'border-dex bg-dex/15 text-dexglow' : 'border-line-strong text-muted hover:border-dexglow hover:text-ink'"
            @click="playCry"
          >
            <Icon name="sound" /><span class="sr-only sm:not-sr-only">{{ t('wtp.cry') }}</span>
          </button>
          <button
            type="button"
            class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-lens/50 px-2.5 font-display text-base uppercase whitespace-nowrap text-lens transition-colors duration-(--dur-1) hover:bg-lens/10 active:translate-y-px"
            @click="playAgain"
          >
            <Icon name="dice" />{{ t('wtp.playAgain') }}
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.shake {
  animation: shake 0.4s ease;
}
@keyframes shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-5px); }
  50% { transform: translateX(5px); }
  75% { transform: translateX(-3px); }
}
</style>
