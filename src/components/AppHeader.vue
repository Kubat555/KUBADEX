<script setup>
// One row, never wrapping: logo, game, menu, search, settings. What gives way when there is less room:
// below 1280px the name of the site; below 1024px, beside a menu of seven entries, the name of the game (its cover stays, the
// name is in the label of the button); below 768px its arrow too. Phone (< 640px): the menu and the settings live in the
// bottom bar, and from 375px there is room for a search button.
// The row asks for its own width without the margins, `@min-[45rem]` = 768px, 60rem = 1024px, 72rem = 1280px: with a large font
// in the browser it can be too narrow for its content on the widest screen, because it does not grow over 1440px.
import { computed, nextTick, ref, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useNavLinks } from '../composables/useNavLinks'
import { cartridge } from '../lib/cartridges'
import { reloadWhenOnline } from '../lib/lostChunk'
import { usePrefsStore } from '../stores/prefs'
import GameCover from './GameCover.vue'
import Icon from './ui/Icon.vue'

const emit = defineEmits(['search'])

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const prefs = usePrefsStore()
const { tools, to, section } = useNavLinks()
const menu = computed(() => ['pokedex', ...tools.value])

// While the code of the first page is loading the route is still empty, but the address bar knows where it leads.
const shown = computed(() => (route.name ? route : router.resolve(window.location.pathname)))
// the game of the address, else the player's; undefined before the first choice
const game = computed(() => cartridge(shown.value.params.game ?? prefs.version))
const chip = computed(() => game.value && t('switcher.chip', { game: game.value.name }))

// The window of the games is not a part of the first screen: its code comes after the first page, or with an earlier click.
// It is asked for once: a load that failed stays failed.
const GameSwitcher = shallowRef(null)
const switching = ref(false)
let switcherCode
function loadSwitcher() {
  switcherCode ??= import('./GameSwitcher.vue').then((module) => { GameSwitcher.value = module.default })
  return switcherCode
}
router.isReady().then(loadSwitcher).catch(() => {}) // no network: the click loads the page anew
async function openSwitcher() {
  try {
    await loadSwitcher()
  } catch {
    return reloadWhenOnline()
  }
  await nextTick() // it has to be on the page before it opens
  switching.value = true
}

const logoUrl = `${import.meta.env.BASE_URL}favicon.svg`
const isApple = /mac|iphone|ipad|ipod/i.test(navigator.userAgentData?.platform || navigator.platform || '') // 'macOS', 'MacIntel'
const shortcut = isApple ? '⌘K' : 'Ctrl K'
</script>

<template>
  <header class="relative z-40 bg-ground sm:sticky sm:top-0">
    <div class="@container wrap flex h-(--header) items-center gap-2 min-[22.5rem]:gap-3 sm:gap-2.5 md:gap-3 lg:gap-4 xl:gap-7">
      <RouterLink :to="to.home" aria-label="KUBADEX" class="group flex shrink-0 items-center gap-2.5 rounded-lg">
        <img
          :src="logoUrl"
          alt=""
          width="32"
          height="32"
          class="size-8 transition-transform duration-(--dur-3) group-hover:rotate-[20deg]"
        />
        <span class="font-display text-[2.125rem] leading-none @max-[72rem]:hidden">KUBADEX</span>
      </RouterLink>

      <button
        type="button"
        :data-game="game?.slug ?? 'national'"
        :aria-label="chip"
        :title="chip"
        aria-haspopup="dialog"
        class="press flex h-12 min-w-0 cursor-pointer items-center gap-2 rounded-lg bg-field pr-2.5 text-left text-base leading-[1.15] font-bold min-[22.5rem]:gap-2.5 min-[22.5rem]:pr-3.5 sm:shrink-0"
        :class="[game ? 'pl-1.5' : 'pl-4', { 'sm:@max-[60rem]:gap-1.5 sm:@max-[60rem]:pr-2.5 sm:@max-[45rem]:pr-1.5': tools.length }]"
        @click="openSwitcher"
      >
        <span v-if="game" class="w-9 shrink-0"><GameCover :game="game.slug" /></span>
        <!-- in two lines on a phone with a large font -->
        <span class="min-w-0" :class="{ 'sm:@max-[60rem]:hidden': tools.length }">{{ game?.name ?? t('switcher.choose') }}</span>
        <Icon name="chevron-down" :size="18" class="@max-[15rem]:hidden" :class="{ 'sm:@max-[45rem]:hidden': tools.length }" />
      </button>

      <nav :aria-label="t('nav.main')" class="ml-auto hidden sm:block">
        <!-- the space between two entries belongs to them, so there is no gap where a click does nothing -->
        <ul class="flex [--space:0.28125rem] xl:-mr-(--space) @min-[45rem]:[--space:0.4375rem] @min-[60rem]:[--space:0.625rem] @min-[72rem]:[--space:0.8125rem]">
          <li v-for="name in menu" :key="name">
            <RouterLink
              :to="to[name]"
              :aria-current="section === name ? (route.name === name ? 'page' : 'true') : undefined"
              class="relative flex h-12 items-center rounded-lg px-(--space) text-[0.9375rem] font-semibold whitespace-nowrap focus-visible:z-1 @min-[45rem]:text-base"
              :class="section === name ? 'text-white' : 'text-white/78 hover:text-white'"
            >
              {{ t(`nav.${name}`) }}
              <span v-if="section === name" aria-hidden="true" class="absolute inset-x-(--space) bottom-0 h-0.75 bg-accent" />
            </RouterLink>
          </li>
        </ul>
      </nav>

      <button
        type="button"
        :aria-label="t('common.search')"
        :title="`${t('common.search')} (${shortcut})`"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K /"
        class="press grid size-12 shrink-0 cursor-pointer place-items-center rounded-lg bg-white/10 max-sm:ml-auto max-[23.4375rem]:hidden sm:@max-[45rem]:size-11"
        @click="emit('search')"
      >
        <Icon name="search" />
      </button>

      <RouterLink
        :to="to.settings"
        :aria-label="t('nav.settings')"
        :title="t('nav.settings')"
        class="press -ml-1 hidden size-11 shrink-0 place-items-center rounded-lg sm:grid xl:-ml-4 @min-[45rem]:size-12"
        :class="section === 'settings' ? 'bg-accent text-on-light' : 'bg-white/10'"
      >
        <Icon name="settings" />
      </RouterLink>
    </div>
    <component :is="GameSwitcher" v-if="GameSwitcher" :open="switching" :current="game?.slug" @close="switching = false" />
  </header>
</template>
