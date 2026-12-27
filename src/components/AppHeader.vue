<script setup>
// Phone (< 640px): the logo and the game, the menu lives in the bottom bar; the home page has the name of the site instead of
// the game. Wider: logo, game, menu, search (opens the palette), settings (there is no bottom bar from 640px) — one row,
// never wrapping:
// 640–1023px: beside a menu of seven entries a game shows its short code, and National, which has none, no picture up to
// 767px; the search button is only an icon;
// 640–1279px: the logo without its name, short labels in a menu of seven entries.
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useNavLinks } from '../composables/useNavLinks'
import { cartridge } from '../lib/cartridges'
import { usePrefsStore } from '../stores/prefs'
import GameSwitcher from './GameSwitcher.vue'
import Icon from './ui/Icon.vue'

const emit = defineEmits(['search'])

// labels for 640–1279px; no aria-label: the hidden label is display:none, so the accessible name is the one on screen
const SHORT = { pokedex: 'nav.short.pokedex', compare: 'nav.short.compare' }

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const prefs = usePrefsStore()
const { tools, to, section } = useNavLinks()
const menu = computed(() => ['pokedex', ...tools.value])

// While the code of the first page is loading the route is still empty, but the address bar knows where it leads.
const shown = computed(() => (route.name ? route : router.resolve(window.location.pathname)))
const isHome = computed(() => shown.value.name === 'home')
// the game of the address, else the player's; undefined before the first choice
const game = computed(() => cartridge(shown.value.params.game ?? prefs.version))
const switching = ref(false)

const logoUrl = `${import.meta.env.BASE_URL}favicon.svg`
const isApple = /mac|iphone|ipad|ipod/i.test(navigator.userAgentData?.platform || navigator.platform || '') // 'macOS', 'MacIntel'
const shortcut = isApple ? '⌘K' : 'Ctrl K'
</script>

<template>
  <header class="relative z-40 bg-bg/85 backdrop-blur-md sm:sticky sm:top-0">
    <div class="mx-auto flex h-(--header) max-w-7xl items-center gap-2 px-4 lg:gap-3">
      <RouterLink :to="to.home" aria-label="KUBADEX" class="group flex shrink-0 items-center gap-2.5 rounded-lg">
        <img
          :src="logoUrl"
          alt=""
          width="32"
          height="32"
          class="size-8 drop-shadow-[0_0_10px_rgba(227,53,13,0.45)] transition-transform duration-(--dur-3) group-hover:rotate-[20deg]"
        />
        <span
          class="font-display text-2xl tracking-[1px] text-ink transition-colors duration-(--dur-2) group-hover:text-dexglow"
          :class="isHome ? 'sm:max-xl:hidden' : 'max-xl:hidden'"
        >KUBADEX</span>
        <span aria-hidden="true" class="ml-1 hidden gap-1 xl:flex">
          <span class="size-1.5 rounded-full bg-dex animate-blink" />
          <span class="size-1.5 rounded-full bg-type-electric" />
          <span class="size-1.5 rounded-full bg-type-grass" />
        </span>
      </RouterLink>

      <button
        type="button"
        :data-game="game?.slug ?? 'national'"
        :aria-label="game && t('switcher.chip', { game: game.name })"
        :title="game && t('switcher.chip', { game: game.name })"
        aria-haspopup="dialog"
        class="flex h-9 min-w-0 items-center gap-2 rounded-lg border border-line-strong bg-surface-1 pr-2.5 pl-1.5 font-display text-base text-ink transition-colors duration-(--dur-1) hover:border-game sm:h-8 sm:shrink-0 sm:pl-1"
        :class="{ 'max-sm:hidden': isHome, 'sm:max-md:pl-2.5': tools.length && !game?.short }"
        @click="switching = true"
      >
        <span
          class="grid size-6 shrink-0 place-items-center rounded-sm bg-game text-game-on"
          :class="{ 'sm:max-md:hidden': tools.length && !game?.short }"
        ><Icon name="cartridge" /></span>
        <span class="truncate" :class="{ 'sm:max-lg:hidden': tools.length && game?.short }">{{ game?.name ?? t('switcher.choose') }}</span>
        <span v-if="tools.length && game?.short" class="hidden sm:max-lg:inline">{{ game.short }}</span>
      </button>

      <nav :aria-label="t('nav.main')" class="ml-auto hidden sm:block">
        <ul class="flex items-center">
          <li v-for="name in menu" :key="name">
            <RouterLink
              :to="to[name]"
              class="relative flex h-9 items-center rounded-md px-1 font-display text-base uppercase whitespace-nowrap transition-colors duration-(--dur-1) min-[680px]:px-1.5 lg:px-2.5"
              :class="section === name ? 'text-ink' : 'text-muted hover:text-ink'"
            >
              <template v-if="tools.length && SHORT[name]">
                <span class="xl:hidden">{{ t(SHORT[name]) }}</span>
                <span class="hidden xl:inline">{{ t(`nav.${name}`) }}</span>
              </template>
              <template v-else>{{ t(`nav.${name}`) }}</template>
              <span v-if="section === name" aria-hidden="true" class="absolute inset-x-1 bottom-0.5 h-0.5 bg-dexglow min-[680px]:inset-x-1.5 lg:inset-x-2.5" />
            </RouterLink>
          </li>
        </ul>
      </nav>

      <button
        type="button"
        :aria-label="t('common.search')"
        :title="t('common.search')"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K /"
        class="hidden h-8 min-w-8 items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface-1 text-sm text-muted transition-colors duration-(--dur-1) hover:text-ink sm:flex lg:pr-1.5 lg:pl-2.5"
        @click="emit('search')"
      >
        <Icon name="search" />
        <span class="hidden lg:inline">{{ t('search.button') }}</span>
        <kbd aria-hidden="true" class="ml-2 hidden rounded border border-line px-1.5 py-1 font-body text-xs leading-none text-dim lg:inline pointer-coarse:hidden">{{ shortcut }}</kbd>
      </button>

      <RouterLink
        :to="to.settings"
        :aria-label="t('nav.settings')"
        :title="t('nav.settings')"
        class="hidden size-8 place-items-center rounded-lg transition-colors duration-(--dur-1) sm:grid"
        :class="section === 'settings' ? 'bg-surface-2 text-ink' : 'text-muted hover:text-ink'"
      >
        <Icon name="settings" />
      </RouterLink>
    </div>
    <span aria-hidden="true" class="absolute inset-x-0 bottom-0 h-0.5 bg-game" />
    <GameSwitcher :open="switching" :current="game?.slug" @close="switching = false" />
  </header>
</template>
