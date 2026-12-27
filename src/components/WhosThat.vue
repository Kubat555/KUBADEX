<script setup>
// "Who's that Pokémon?": the Pokémon of the day first, then endless bonus rounds. Always the 386 Pokémon of Generations
// I–III, whatever the game: the same one for everybody on a given day.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { loadEntry, loadRows } from '../lib/api'
import { eraRows, pickRow } from '../lib/gameDex'
import { nameOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { isGuessCorrect, normalize } from '../lib/search'
import { readJSON, writeJSON } from '../lib/storage'
import { lineEm, wordEm } from '../lib/titleSize'
import TypeBadge from './TypeBadge.vue'
import Btn from './ui/Btn.vue'
import Icon from './ui/Icon.vue'

// the game that the answer opens in
const props = defineProps({ game: { type: String, required: true } })

const { t } = useI18n()
const titleId = useId()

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
const input = ref(null)
const isShaking = ref(false) // after a wrong guess, until the animation ends
const guessMsg = ref('') // i18n key of the answer to the last wrong guess, so it follows a language switch

function clearGuess() {
  guess.value = ''
  guessMsg.value = ''
  isShaking.value = false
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
  isShaking.value = true
  guess.value = ''
  input.value.focus() // also after a press on the button: on a phone the keyboard stays open for the next guess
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

const brokenArt = ref(null) // slug of the picture that did not come: a question mark stands for it
</script>

<template>
  <section class="on-accent" :aria-labelledby="titleId">
    <div class="wrap flex flex-col gap-4.5 pt-8 pb-9 sm:flex-row sm:items-center sm:gap-8 sm:py-9 md:min-h-84.5 md:gap-10 md:py-11 lg:gap-18">
      <!-- The same box while it loads, as a silhouette and as the answer: nothing jumps. The negative margin is the empty edge
           of every artwork. -->
      <component
        :is="featured && revealed ? 'router-link' : 'div'"
        :to="featured && revealed ? answerPath : undefined"
        :tabindex="featured && revealed ? -1 : undefined"
        class="group m-[-10px] grid size-[210px] shrink-0 place-items-center md:m-[-13px] md:size-[276px]"
      >
        <img
          v-if="featured && brokenArt !== featured.slug"
          :src="`${MEDIA}art/${featured.slug}.avif`"
          :alt="revealed ? nameOf(featured) : '???'"
          width="475"
          height="475"
          loading="lazy"
          class="size-full object-contain transition-[scale,filter] duration-(--dur-4) select-none"
          :class="revealed ? 'group-hover:scale-105' : 'brightness-0'"
          draggable="false"
          @error="brokenArt = featured.slug"
        />
        <span v-else aria-hidden="true" class="font-display text-[190px] leading-[0.8] md:text-[250px]">?</span>
      </component>

      <div class="@container flex w-full min-w-0 flex-1 flex-col items-start gap-4.5">
        <h2 v-if="!featured || !revealed" :id="titleId" class="title-fit font-display text-balance [--max:3.625rem] sm:[--max:4.75rem] md:[--max:6rem]" :style="{ '--em': wordEm(t('wtp.title')) }">{{ t('wtp.title') }}</h2>
        <h2 v-else :id="titleId" class="w-full">
          <span class="mb-2 block text-lg leading-normal font-bold" :class="solved ? 'text-(--right)' : 'text-(--quiet)'">{{ t(solved ? 'wtp.solved' : 'wtp.gaveUp') }}</span>
          <RouterLink
            :to="answerPath"
            class="title-fit block w-fit font-display decoration-[0.06em] underline-offset-[0.08em] [--max:4.5rem] hover:underline md:[--max:6rem]"
            :style="{ '--em': lineEm(`${nameOf(featured)}!`) }"
          >{{ nameOf(featured) }}<span v-if="solved">!</span></RouterLink>
        </h2>

        <template v-if="failed">
          <p class="text-[1.0625rem] font-medium">{{ t('errors.loadFailed') }}. {{ t('errors.loadFailedHint') }}</p>
          <Btn :disabled="loading" :aria-busy="loading" @click="load">{{ t('common.retry') }}</Btn>
        </template>

        <!-- the Pokémon are still loading: as high as the quiz -->
        <p v-else-if="!featured" class="min-h-26.5 text-[1.0625rem] font-medium">{{ t('common.loading') }}</p>

        <!-- unsolved: the quiz -->
        <template v-else-if="!revealed">
          <form class="flex w-full flex-wrap items-center gap-x-5 gap-y-1" :class="{ shake: isShaking }" @animationend="isShaking = false" @submit.prevent="submitGuess">
            <div class="flex w-full max-w-full gap-2.5 sm:w-auto">
              <input
                ref="input"
                v-model="guess"
                type="text"
                autocomplete="off"
                :aria-label="t('wtp.guessLabel')"
                :placeholder="t('wtp.placeholder')"
                class="h-13 w-full min-w-0 rounded-lg border-2 border-on-light bg-white px-4 text-[1.0625rem] text-on-light scheme-light placeholder:text-on-light/65 sm:w-80"
              />
              <Btn type="submit">{{ t('wtp.submit') }}</Btn>
            </div>
            <button v-if="misses >= 3" type="button" class="min-h-11 cursor-pointer text-base font-semibold underline underline-offset-3" @click="giveUp">{{ t('wtp.giveUp') }}</button>
          </form>
          <div class="flex min-h-9 flex-wrap items-center gap-x-5 gap-y-2.5 text-base font-semibold">
            <p v-if="guessMsg" :key="`msg-${misses}`" role="alert" class="text-(--wrong)">{{ t(guessMsg) }}</p>
            <p v-else-if="!misses" class="text-(--quiet)">{{ t('wtp.range') }}</p>
            <div v-if="misses >= 1" class="flex flex-wrap items-center gap-2">
              <span class="text-(--quiet)">{{ t('wtp.hint') }}</span>
              <TypeBadge v-for="type in featured.types" :key="type" :type="type" size="sm" />
              <span v-if="misses >= 2">{{ genus }}</span>
            </div>
            <p v-if="streak >= 2" class="flex items-center gap-1.5"><Icon name="flame" />{{ t('wtp.streak', { n: streak }) }}</p>
          </div>
        </template>

        <!-- revealed -->
        <template v-else>
          <div class="flex min-h-9 flex-wrap items-center gap-x-5 gap-y-2.5 text-base font-semibold">
            <div class="flex flex-wrap items-center gap-2">
              <TypeBadge v-for="type in featured.types" :key="type" :type="type" size="sm" />
              <span>{{ genus }}</span>
            </div>
            <p v-if="streak >= 2" class="flex items-center gap-1.5"><Icon name="flame" />{{ t('wtp.streak', { n: streak }) }}</p>
          </div>
          <div class="flex flex-wrap gap-2.5">
            <Btn @click="playCry"><Icon name="sound" :class="{ 'text-accent': crying }" />{{ t('wtp.cry') }}</Btn>
            <Btn @click="playAgain"><Icon name="dice" />{{ t('wtp.playAgain') }}</Btn>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* texts that can be read on yellow, at least 5:1 */
section {
  --wrong: #a12208;
  --right: #1f5c2b;
  --quiet: #5a4700;
}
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
