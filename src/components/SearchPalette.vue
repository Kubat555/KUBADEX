<script setup>
// Global search (Ctrl/⌘+K, "/", the search buttons): a modal <dialog> with an ARIA 1.2 combobox. One list of every Pokémon
// and form and of all games. A Pokémon opens in the current game, or in National if that game does not have it; a game
// becomes the player's game.
// Focus stays in the field; ↑/↓ move the active option (aria-activedescendant), Enter opens it, Esc closes.
// Phone: full screen. Wider: a window near the top; a click outside it closes. From 1024px it shows the active option once
// more, large. The parent owns `open`.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import porygon2 from '../assets/shell/porygon2.webp'
import snorlax from '../assets/shell/snorlax.webp'
import { artUrl, loadRows } from '../lib/api'
import { CARTRIDGES } from '../lib/cartridges'
import { boxUrl, HERO } from '../lib/covers'
import { dexList, eraRows } from '../lib/gameDex'
import { nameOf, sublineOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { searchPokemon } from '../lib/search'
import { wordEm } from '../lib/titleSize'
import { dexNo } from '../lib/utils'
import { usePrefsStore } from '../stores/prefs'
import games from '../data/v2/games.json'
import GameCover from './GameCover.vue'
import Btn from './ui/Btn.vue'
import GameSprite from './ui/GameSprite.vue'
import Icon from './ui/Icon.vue'
import SearchField from './ui/SearchField.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
})
const emit = defineEmits(['close'])

const { t } = useI18n()
const router = useRouter()
const prefs = usePrefsStore()
const listId = useId()
const optionId = (i) => `${listId}-${i}`

const dialog = ref(null)
const field = ref(null)
const query = ref('')
const active = ref(0)
const rows = shallowRef(null) // of loadRows(), loaded on the first open
const failed = ref(false)
let returnFocus = null

const LIMIT = 8
const GAME_PLACES = 2 // kept for games in a list full of Pokémon, or "z-a" would show Zapdos and seven more

const GAMES = CARTRIDGES.map(({ slug, name, year, short = '' }, i) => ({
  id: 1e6 + i, // behind every Pokémon that matches as well
  game: slug,
  name,
  year,
  names: short.length > 1 ? [slug, name, short] : [slug, name], // one letter is the code of several games
}))
// one array for the whole tab: the search builds its keys once for each array
const entries = computed(() => [...rows.value, ...GAMES])

// the Pokémon of the current game by id, with the types they have in it, and which of them are on its cards
const inGame = computed(() => {
  const list = eraRows(rows.value, prefs.current)
  const cards = dexList(list, prefs.current, null).map(({ row }) => row.id)
  return { byId: new Map(list.map((row) => [row.id, row])), cards: new Set(cards) }
})

const found = computed(() => {
  if (!rows.value) return []
  const { byId, cards } = inGame.value
  const hits = searchPokemon(entries.value, query.value, {
    limit: Infinity,
    numberOf: ({ species }) => species,
    isHere: ({ id, game }) => !!game || byId.has(id),
    // the form on the card before the other forms: "deoxys" in LeafGreen is the Defense Forme
    orderOf: ({ id, species }) => (cards.has(id) ? species : 1e5 + id),
  })
  const gameHits = hits.filter(({ game }) => game)
  const pokemon = hits.filter(({ game }) => !game).slice(0, LIMIT - Math.min(gameHits.length, GAME_PLACES))
  const shown = new Set([...pokemon, ...gameHits.slice(0, LIMIT - pokemon.length)])
  return hits.filter((hit) => shown.has(hit))
})

// `name` is the large line: that of a form with the species in it is enough ("Mega Garchomp"), any other form is named in the
// line under it. A Pokémon that the game does not have opens in National, so its colour is that of its types there.
const results = computed(() => found.value.map((entry) => {
  const { id, game } = entry
  if (game) {
    return {
      id, game,
      name: entry.name,
      line: t('search.game'),
      number: entry.year,
      side: t('search.game'),
      art: boxUrl(game) ?? artUrl(HERO[game]),
      path: `/${game}/pokedex`,
    }
  }
  const here = inGame.value.byId.get(id)
  const label = sublineOf(entry)
  const hasOwnName = label?.includes(nameOf(entry))
  const number = dexNo(entry.species)
  const types = here?.types ?? entry.types.map((i) => games.types[i])
  const typeNames = types.map((type) => t(`types.${type}`)).join(', ')
  return {
    id, number,
    slug: entry.slug,
    name: hasOwnName ? label : nameOf(entry),
    form: hasOwnName ? null : label,
    line: [number, !hasOwnName && label, here && typeNames].filter(Boolean).join(', '),
    side: typeNames,
    tile: `var(--color-type-${types[0]})`,
    art: artUrl(entry.slug),
    isAway: !here,
    path: pokemonPath(here ? prefs.current : 'national', entry),
  }
}))
const expanded = computed(() => results.value.length > 0)
const chosen = computed(() => results.value[active.value])
watch(results, () => {
  stopResting()
  active.value = 0
})

// The large picture of the active option. In rem, as the classes with `lg:`; not only hidden on narrower screens, or a phone
// would load the pictures.
const wide = window.matchMedia?.('(width >= 64rem)')
const isWide = ref(wide?.matches ?? false)
const onWide = (e) => (isWide.value = e.matches)
wide?.addEventListener('change', onWide)
onBeforeUnmount(() => wide?.removeEventListener('change', onWide))

// The option under the mouse becomes the active one. Beside the large picture only when the mouse rests on it: on the way to
// the picture it crosses other options.
let resting = 0
const stopResting = () => clearTimeout(resting)
function onHover(i) {
  stopResting()
  if (!isWide.value) active.value = i
  else if (i !== active.value) resting = setTimeout(() => (active.value = i), 100)
}

// what is said under the field when there is no list: a hint, loading, nothing found or a load error
const message = computed(() => {
  if (failed.value) return t('search.failed')
  if (!query.value.trim()) return t('search.hint')
  if (!rows.value) return t('common.loading')
  return t('search.empty', { q: query.value.trim() })
})
// announced by screen readers as the list changes
const status = computed(() => (expanded.value ? t('search.count', results.value.length) : query.value.trim() ? message.value : ''))

async function loadOnce() {
  if (rows.value) return
  failed.value = false
  try {
    rows.value = await loadRows()
  } catch {
    failed.value = true // the next open tries again
  }
}

// the button goes away with the click, and the focus with it
function retry() {
  field.value.focus()
  loadOnce()
}

async function show() {
  query.value = ''
  returnFocus = document.activeElement
  if (!dialog.value.open) dialog.value.showModal()
  await nextTick()
  field.value?.focus()
  loadOnce()
}
onMounted(() => props.open && show()) // opened before its code was there
watch(() => props.open, (open) => {
  if (open) show()
  else if (dialog.value?.open) dialog.value.close() // focus is returned in onClosed
})

// fires for our own close() and when the browser closes the dialog by itself (e.g. a repeated Esc).
// Focus goes back to the opener only if nothing has it: the event can come late, after a navigation
// has already moved the focus to the new page.
function onClosed() {
  const focused = document.activeElement
  const lost = !focused || focused === document.body || dialog.value?.contains(focused)
  if (lost && returnFocus?.isConnected) returnFocus.focus({ preventScroll: true })
  returnFocus = null
  if (props.open) emit('close')
}

// a click on the dimmed area around the panel closes; one that only ends there (text selection dragged
// out of the field) does not
let downOnBackdrop = false
function onBackdropDown(e) {
  downOnBackdrop = e.target === e.currentTarget
}
function onBackdropClick(e) {
  if (downOnBackdrop && e.target === e.currentTarget) emit('close')
  downOnBackdrop = false
}

// leaving the page another way (Back, a link) closes the palette too; a query-only change is not leaving it
// (a page's debounced search text can land in its URL just after the palette was opened)
watch(() => router.currentRoute.value.path, () => props.open && emit('close'))

function go(result) {
  if (!result) return
  router.push(result.path)
  leave(result)
}

// also after a click on the large picture: that is a link, it opens the page itself
function leave({ game }) {
  if (game) prefs.choose(game)
  emit('close')
}

async function move(step) {
  const n = results.value.length
  if (!n) return
  active.value = (active.value + step + n) % n
  await nextTick()
  document.getElementById(optionId(active.value))?.scrollIntoView({ block: 'nearest' })
}

function onKeydown(e) {
  if (e.isComposing) return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault() // keep the caret in place
    move(e.key === 'ArrowDown' ? 1 : -1)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    go(results.value[active.value])
  } else if (e.key === 'Escape') {
    e.preventDefault() // handled here, so the dialog does not also get `cancel`
    emit('close')
  }
}
</script>

<template>
  <dialog
    ref="dialog"
    :aria-label="t('search.label')"
    class="search-palette fixed inset-0 m-0 size-full max-h-none max-w-none bg-transparent p-0 text-white backdrop:bg-ground/80 sm:p-4"
    @cancel.prevent="emit('close')"
    @close="onClosed"
    @mousedown="onBackdropDown"
    @click="onBackdropClick"
  >
    <div class="window on-panel flex h-full flex-col overflow-hidden sm:mx-auto sm:mt-(--top) sm:h-auto sm:max-h-[calc(100%-var(--top))] sm:max-w-160 sm:rounded-[10px] lg:max-w-285">
      <div class="on-stripes flex shrink-0 gap-2 px-4 py-(--head) sm:gap-3 sm:px-5">
        <SearchField
          ref="field"
          v-model="query"
          type="text"
          role="combobox"
          :label="t('search.label')"
          :aria-expanded="expanded"
          :aria-controls="listId"
          aria-autocomplete="list"
          :aria-activedescendant="expanded ? optionId(active) : undefined"
          :placeholder="t('search.placeholder')"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="go"
          class="field flex-1"
          @keydown="onKeydown"
        />
        <button
          type="button"
          :aria-label="t('common.close')"
          class="press grid size-(--field-height) shrink-0 cursor-pointer place-items-center rounded-lg bg-control"
          @click="emit('close')"
        >
          <Icon name="close" :size="24" />
        </button>
      </div>

      <!-- With the large picture the window has the height of a full list, so it does not jump while one types. -->
      <div
        v-show="expanded"
        class="found grid min-h-0 gap-4.5"
      >
        <ul
          :id="listId"
          role="listbox"
          :aria-label="t('search.results')"
          class="list flex flex-col overflow-y-auto overscroll-contain"
          @mouseleave="stopResting"
        >
          <li
            v-for="(result, i) in results"
            :id="optionId(i)"
            :key="result.id"
            role="option"
            :aria-selected="i === active"
            class="flex shrink-0 cursor-pointer items-center gap-3 rounded-lg py-(--around) pr-3 pl-1.5 sm:gap-4 sm:pr-4.5"
            :class="i === active ? 'bg-accent text-on-light' : 'press'"
            @mousedown.prevent
            @mousemove="onHover(i)"
            @click="go(result)"
          >
            <span class="grid size-(--picture) shrink-0 place-items-center overflow-hidden rounded-[7px]" :style="{ background: result.tile }">
              <GameCover v-if="result.game" :game="result.game" />
              <GameSprite v-else set="home" :slug="result.slug" :box="66" class="size-[90%]! [&>img]:size-full" />
            </span>
            <!-- nothing is cut: a long text makes the option higher -->
            <span class="@container flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 text-sm leading-[1.2] font-medium sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-4 sm:text-[0.9375rem]">
              <span class="title-fit w-full font-display text-balance [--max:1.8125rem] sm:[--max:2.125rem]" :style="{ '--em': wordEm(result.name) }">{{ result.name }}</span>
              <span class="sm:col-start-1">{{ result.line }}</span>
              <span v-if="result.isAway" class="sm:col-start-2 sm:row-span-2 sm:row-start-1" :class="{ 'text-soft': i !== active }">{{ t('search.notHere') }}</span>
            </span>
            <Icon name="arrow-right" :size="26" :class="{ 'max-sm:hidden sm:invisible': i !== active }" />
          </li>
        </ul>

        <RouterLink
          v-if="isWide && chosen"
          :to="chosen.path"
          :data-game="chosen.game"
          class="press @container mt-(--above) mb-(--below) flex min-h-0 flex-col overflow-hidden rounded-lg p-(--inside) focus-visible:-outline-offset-6"
          :class="chosen.game ? 'on-field' : 'on-tile'"
          :style="{ '--tile': chosen.tile }"
          @click.exact="leave(chosen)"
        >
          <span class="flex items-baseline justify-between gap-4 text-[1.1875rem] leading-none font-semibold">
            <span class="font-display text-[2.5rem] leading-[0.8]">{{ chosen.number }}</span>
            <span>{{ chosen.side }}</span>
          </span>
          <!-- an artwork has empty edges of its own, a box has none -->
          <img
            :key="chosen.id"
            :src="chosen.art"
            alt=""
            decoding="async"
            class="min-h-0 w-full flex-1 object-contain"
            :class="chosen.game && chosen.game !== 'national' ? 'my-6' : '-mt-2 -mb-1 max-h-[475px]'"
          />
          <span v-if="chosen.form" class="mb-2.5 text-[1.1875rem] leading-none font-semibold">{{ chosen.form }}</span>
          <span class="title-fit font-display leading-[0.78] [--max:6.5rem]" :style="{ '--em': wordEm(chosen.name) }">{{ chosen.name }}</span>
          <span class="mt-(--gap) flex h-(--button) shrink-0 items-center justify-center gap-2.5 rounded-lg bg-accent text-lg leading-none font-bold text-on-light">
            {{ t(chosen.isAway ? 'pokemon.openNational' : 'search.open') }}
            <Icon name="arrow-right" />
          </span>
        </RouterLink>
      </div>

      <div v-if="!expanded" class="flex flex-col items-center gap-5 px-4 py-14 text-center sm:py-12">
        <img :src="query.trim() && rows ? snorlax : porygon2" alt="" width="128" height="128" class="pixelated" />
        <p class="max-w-full text-lg leading-snug font-medium text-pretty wrap-anywhere">{{ message }}</p>
        <Btn v-if="failed" primary @click="retry">{{ t('common.retry') }}</Btn>
      </div>
      <p class="sr-only" aria-live="polite">{{ status }}</p>
    </div>
  </dialog>
</template>

<style>
/* the page behind the open palette does not scroll */
:root:has(.search-palette[open]) { overflow: hidden; }
/* the only field here, and it has the focus from the start: the caret shows it, a white frame around white would stay forever */
.search-palette input:focus-visible { outline: none; }

/* the field is larger than elsewhere */
.search-palette .field input {
  height: var(--field-height); padding-left: 2.875rem; font-size: 1.125rem; line-height: calc(1.75 / 1.125); font-weight: 600;
  @media (width >= 40rem) { padding-left: 3.875rem; font-size: 1.625rem; }
}
.search-palette .field svg {
  @media (width >= 40rem) { left: 1.25rem; width: 1.625rem; height: 1.625rem; }
}
</style>

<style scoped>
.found {
  grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr);
  @media (width < 40rem) { flex: 1; }
  @media (width >= 64rem) { height: var(--full); grid-template-columns: minmax(0, 1fr) minmax(0, 0.73fr); padding-right: 1.125rem; }
}
.list {
  gap: 0.625rem; padding-inline: 0.625rem; padding-top: 0.75rem; padding-bottom: max(1.5rem, env(safe-area-inset-bottom));
  @media (width >= 40rem) { gap: 0.25rem; padding-top: var(--above); padding-right: 1.125rem; padding-bottom: var(--below); padding-left: 0.875rem; }
  @media (width >= 64rem) { padding-right: 0; }
}

/* In rem, so that all eight options still fit with a larger font: from a window 711px high on a computer. */
.window {
  --top: 0px;
  --head: 0.875rem;
  --field-height: 3.25rem;
  --picture: 4.5rem;
  --around: 0.375rem; /* of the picture of an option */
}
@media (width >= 40rem) {
  .window {
    --top: clamp(0px, 100dvh - 52.125rem, 4.125rem);
    --head: 1.25rem;
    --field-height: 4rem;
    --picture: 4.125rem;
    --above: 1rem;
    --below: 1.125rem;
    --inside: 1.625rem;
    --button: 3.5rem;
    --gap: 1.125rem;
    --full: calc(8 * (var(--picture) + 2 * var(--around)) + 7 * 0.25rem + var(--above) + var(--below));
  }
}
@media (width >= 40rem) and (height < 51.25rem) {
  .window {
    --head: 0.75rem;
    --field-height: 3.5rem;
    --picture: 3.75rem;
    --around: 0.25rem;
    --above: 0.75rem;
    --below: 0.875rem;
    --inside: 1.25rem;
    --button: 3rem;
    --gap: 0.75rem;
  }
}
</style>
