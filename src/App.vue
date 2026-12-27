<script setup>
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { START_LOCATION, useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import AppHeader from './components/AppHeader.vue'
import BottomNav from './components/BottomNav.vue'
import { cartridge } from './lib/cartridges'
import { reloadWhenOnline } from './lib/lostChunk'
import { onPageAfterEnter, onPageEnter } from './lib/pageTransition'
import { pageKey } from './router'

// heavy lists stay alive for an instant Back; their state itself lives in the URL
const CACHED_PAGES = ['PokedexView', 'MovedexView', 'MapExplorerView']

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const mainEl = ref(null)

// The search is not a part of the first screen: its code comes right after the first page, so that it is there for whoever
// presses ⌘K and types at once, or with an earlier opening. It is asked for once: a load that failed stays failed.
const SearchPalette = shallowRef(null)
const paletteOpen = ref(false)
let paletteCode
function loadPalette() {
  paletteCode ??= import('./components/SearchPalette.vue').then((module) => { SearchPalette.value = module.default })
  return paletteCode
}
router.isReady().then(loadPalette).catch(() => {}) // no network: the next opening loads the page anew
watch(paletteOpen, (open) => {
  if (!open) return
  loadPalette().catch(() => {
    paletteOpen.value = false
    reloadWhenOnline()
  })
})

// Pages with `meta.titleKey` get "<title> · <game> — KUBADEX", those without a game "<title> — KUBADEX"; a page without the
// key (the pokemon entry) sets its own title.
// Set as soon as the navigation is confirmed, not after the transition: a tab opened in the background runs
// no transition until it is shown, and its title is exactly what the user sees of it meanwhile.
function applyTitle(to) {
  const key = to.meta.titleKey
  if (!key) return
  const game = cartridge(to.params.game)?.name
  document.title = `${t(key)}${game ? ` · ${game}` : ''} — KUBADEX`
}
watch(locale, () => applyTitle(route))

// After a navigation the new page takes the focus, so keyboard and screen reader users start at its content.
// Not on the first page: there focus stays at the top of the document and the first Tab reaches the skip link.
let moveFocus = false
const removeAfterEach = router.afterEach((to, from, failure) => {
  if (failure) return
  applyTitle(to)
  if (from !== START_LOCATION) moveFocus = true
})
onBeforeUnmount(removeAfterEach)

function onAfterEnter() {
  onPageAfterEnter()
  if (moveFocus) mainEl.value?.focus({ preventScroll: true })
}

function skipToContent() {
  mainEl.value?.focus({ preventScroll: true })
}

// Ctrl/⌘+K toggles the search palette from anywhere; "/" opens it unless the user is typing.
// `code` keeps ⌘K working on non-Latin layouts (Russian: the K key types "л").
function isTyping(el) {
  return !!el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))
}
function onGlobalKeydown(e) {
  if (e.defaultPrevented || e.isComposing) return
  const key = String(e.key ?? '') // autofill fires keydown without a key
  const cmdK = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyK' || key.toLowerCase() === 'k')
  const slash = key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(document.activeElement)
  if (!cmdK && !slash) return
  e.preventDefault()
  paletteOpen.value = cmdK ? !paletteOpen.value : true
}
onMounted(() => window.addEventListener('keydown', onGlobalKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKeydown))
</script>

<template>
  <a
    href="#main"
    class="skip-link rounded-lg bg-accent px-4 py-3 font-bold text-on-light"
    @click.prevent="skipToContent"
  >{{ t('nav.skip') }}</a>

  <div class="flex min-h-screen flex-col pb-[calc(var(--tabbar)+env(safe-area-inset-bottom))] sm:pb-0">
    <AppHeader @search="paletteOpen = true" />
    <!-- As wide as the window: the side margins are those of the page (`wrap`), a band has none. At least one screen high, so
         that the footer does not show up and move away while a page loads. -->
    <main id="main" ref="mainEl" tabindex="-1" class="min-h-svh w-full flex-1">
      <RouterView v-slot="{ Component, route: shown }">
        <Transition name="page" mode="out-in" @enter="onPageEnter" @after-enter="onAfterEnter">
          <KeepAlive :include="CACHED_PAGES" :max="3">
            <component :is="Component" :key="pageKey(shown)" />
          </KeepAlive>
        </Transition>
      </RouterView>
    </main>
    <footer class="text-sm leading-normal text-soft">
      <i18n-t keypath="footer.text" tag="p" scope="global" class="wrap py-7 text-pretty sm:py-8">
        <template #source>
          <a href="https://pokeapi.co" target="_blank" rel="noopener" class="text-white underline">PokéAPI</a>
        </template>
      </i18n-t>
    </footer>
  </div>

  <BottomNav @search="paletteOpen = true" />
  <component :is="SearchPalette" v-if="SearchPalette" :open="paletteOpen" @close="paletteOpen = false" />
</template>

<style>
.page-enter-active, .page-leave-active { transition: opacity 0.12s ease, transform 0.12s ease; }
.page-enter-from { opacity: 0; transform: translateY(6px); }
.page-leave-to { opacity: 0; }

/* first Tab stop of every page: out of view until it has focus */
.skip-link { position: fixed; top: 0.5rem; left: 1rem; z-index: 50; transform: translateY(-200%); }
.skip-link:focus { transform: none; }

/* <main> takes focus only programmatically (after a navigation, skip link); a frame around the whole page is noise */
#main:focus { outline: none; }

/* Keyboard focus never lands under the fixed bottom bar (phone) or the sticky header (wider). In rem, as the classes that show
   and hide them. */
html { scroll-padding-bottom: calc(var(--tabbar) + env(safe-area-inset-bottom)); }
@media (width >= 40rem) {
  html { scroll-padding-top: calc(var(--header) + 1rem); scroll-padding-bottom: 0; }
}
</style>
