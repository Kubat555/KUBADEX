<script setup>
// Global search (Ctrl/⌘+K, "/", the search buttons): a modal <dialog> with an ARIA 1.2 combobox. One list of every Pokémon
// and form and of all games. A Pokémon opens in the current game, or in National if that game does not have it; a game
// becomes the player's game.
// Focus stays in the field; ↑/↓ move the active option (aria-activedescendant), Enter opens it, Esc closes.
// Phone: full screen. Wider: a panel near the top; a click outside it closes. The parent owns `open`.
import { computed, nextTick, ref, shallowRef, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { loadRows } from '../lib/api'
import { CARTRIDGES } from '../lib/cartridges'
import { dexList, eraRows } from '../lib/gameDex'
import { nameOf, sublineOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { searchPokemon } from '../lib/search'
import { dexNo } from '../lib/utils'
import { usePrefsStore } from '../stores/prefs'
import Icon from './ui/Icon.vue'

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
const input = ref(null)
const query = ref('')
const active = ref(0)
const rows = shallowRef(null) // of loadRows(), loaded on the first open
const failed = ref(false)
let returnFocus = null

const LIMIT = 8
const GAME_PLACES = 2 // kept for games in a list full of Pokémon, or "z-a" would show Zapdos and seven more
const HOME = `${import.meta.env.BASE_URL}media/v2/home/`

const GAMES = CARTRIDGES.map(({ slug, name, short = '' }, i) => ({
  id: 1e6 + i, // behind every Pokémon that matches as well
  game: slug,
  name,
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
  const games = hits.filter(({ game }) => game)
  const pokemon = hits.filter(({ game }) => !game).slice(0, LIMIT - Math.min(games.length, GAME_PLACES))
  const shown = new Set([...pokemon, ...games.slice(0, LIMIT - pokemon.length)])
  return hits.filter((hit) => shown.has(hit))
})

const results = computed(() => found.value.map((entry) => {
  const { id, game } = entry
  if (game) return { id, game, name: entry.name, line: t('search.game'), path: `/${game}/pokedex` }
  const here = inGame.value.byId.get(id)
  return {
    id,
    picture: `${HOME}${entry.slug}.avif`,
    number: dexNo(entry.species),
    name: nameOf(entry),
    line: [sublineOf(entry), ...(here?.types ?? []).map((type) => t(`types.${type}`))].filter(Boolean).join(' · '),
    isAway: !here,
    path: pokemonPath(here ? prefs.current : 'national', entry),
  }
}))
const expanded = computed(() => results.value.length > 0)
watch(results, () => (active.value = 0))

// the line under the field when there is no list: a hint, loading, nothing found or a load error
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

watch(() => props.open, async (open) => {
  if (!open) {
    if (dialog.value?.open) dialog.value.close() // focus is returned in onClosed
    return
  }
  query.value = ''
  returnFocus = document.activeElement
  if (!dialog.value.open) dialog.value.showModal()
  await nextTick()
  input.value?.focus()
  loadOnce()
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
  if (result.game) prefs.choose(result.game)
  router.push(result.path)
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
    class="search-palette fixed inset-0 m-0 size-full max-h-none max-w-none bg-transparent p-0 text-ink backdrop:bg-bg/80 sm:px-4 sm:pt-[12vh]"
    @cancel.prevent="emit('close')"
    @close="onClosed"
    @mousedown="onBackdropDown"
    @click="onBackdropClick"
  >
    <div
      class="flex h-full flex-col overflow-hidden bg-surface-1 sm:mx-auto sm:h-auto sm:max-h-[min(36rem,80vh)] sm:max-w-xl sm:rounded-2xl sm:border sm:border-line-strong sm:shadow-[0_24px_60px_rgb(0_0_0/0.55)]"
    >
      <div class="flex shrink-0 items-center gap-3 border-b-2 border-line pr-1.5 pl-4 transition-colors duration-(--dur-1) focus-within:border-lens">
        <Icon name="search" class="text-muted" />
        <input
          ref="input"
          v-model="query"
          type="text"
          role="combobox"
          :aria-label="t('search.label')"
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
          class="search-palette__input h-14 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-dim"
          @keydown="onKeydown"
        />
        <button
          type="button"
          :aria-label="t('common.close')"
          class="grid size-11 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-(--dur-1) hover:text-ink active:translate-y-px"
          @click="emit('close')"
        >
          <Icon name="close" />
        </button>
      </div>

      <ul
        v-show="expanded"
        :id="listId"
        role="listbox"
        :aria-label="t('search.results')"
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
      >
        <li
          v-for="(result, i) in results"
          :id="optionId(i)"
          :key="result.id"
          role="option"
          :aria-selected="i === active"
          class="flex h-12 cursor-pointer items-center gap-3 rounded-lg px-3 transition-colors duration-(--dur-1)"
          :class="i === active ? 'bg-surface-2' : null"
          @mousedown.prevent
          @mousemove="active = i"
          @click="go(result)"
        >
          <span v-if="result.game" :data-game="result.game" class="grid size-10 shrink-0 place-items-center">
            <span class="grid size-6 place-items-center rounded-sm bg-game text-game-on"><Icon name="cartridge" /></span>
          </span>
          <img v-else :src="result.picture" alt="" width="40" height="40" class="shrink-0" decoding="async" />
          <span class="num w-11 shrink-0 text-sm text-dim">{{ result.number }}</span>
          <span class="min-w-0 flex-1">
            <span class="block truncate font-display text-base text-ink">{{ result.name }}</span>
            <!-- a line that is too long is cut before “not in this game”, never in it -->
            <span class="flex text-xs text-muted">
              <span class="truncate">{{ result.line }}</span>
              <span v-if="result.isAway" class="shrink-0 whitespace-pre">{{ result.line && ' · ' }}{{ t('search.notHere') }}</span>
            </span>
          </span>
          <Icon v-if="i === active" name="arrow-right" class="text-dexglow" />
        </li>
      </ul>

      <p v-if="!expanded" class="px-4 py-6 text-sm text-muted text-pretty">{{ message }}</p>
      <p class="sr-only" aria-live="polite">{{ status }}</p>
    </div>
  </dialog>
</template>

<style>
/* the page behind the open palette does not scroll */
:root:has(.search-palette[open]) { overflow: hidden; }
/* the field shows focus by the lens-coloured line under it (focus-within), not by the global outline */
.search-palette__input:focus-visible { outline: none; }
</style>
