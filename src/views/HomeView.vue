<script setup>
// The home page: pick a game, and the whole site becomes its Pokédex.
import { useI18n } from 'vue-i18n'
import { useNavLinks } from '../composables/useNavLinks'
import { cartridge } from '../lib/cartridges'
import { usePrefsStore } from '../stores/prefs'
import CartridgeArt from '../components/CartridgeArt.vue'
import CartridgeShelf from '../components/CartridgeShelf.vue'
import WhosThat from '../components/WhosThat.vue'
import Icon from '../components/ui/Icon.vue'

const { t } = useI18n()
const prefs = usePrefsStore()

// Both are read once, when the page opens: a click on a cartridge changes the player's game at once, and this page, which is
// still there until the next one has loaded, must not move under the finger.
const last = cartridge(prefs.version) // undefined on the first visit
const lastPokedex = useNavLinks().to.value.pokedex
</script>

<template>
  <div class="wrap py-6">
    <div class="mb-6 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:gap-4 lg:mb-8" :data-game="last?.slug ?? 'national'">
      <div class="flex flex-col justify-between gap-3">
        <div>
          <h1 class="font-display text-[32px] leading-9 text-ink sm:text-[40px] sm:leading-11">{{ t('home.title') }} <span class="text-game-ink">{{ t('home.accent') }}</span></h1>
          <p class="mt-1 max-w-2xl text-sm text-pretty text-muted">{{ t('home.lead') }}</p>
        </div>
        <RouterLink
          v-if="last"
          :to="lastPokedex"
          class="relative flex h-24 items-stretch gap-3.5 overflow-hidden rounded-xl border border-line bg-game-tint pr-3.5 pl-3 text-ink transition-colors duration-(--dur-1) hover:border-game"
        >
          <!-- plugged in: the slot at the lower edge hides the contacts -->
          <CartridgeArt :game="last.slug" :scale="3" class="-mb-2 self-end" />
          <span aria-hidden="true" class="absolute inset-x-0 bottom-0 h-1 bg-game" />
          <span class="flex min-w-0 flex-col justify-center">
            <span class="eyebrow">{{ t('home.continue') }}</span>
            <span class="font-display text-2xl leading-7">{{ last.name }}</span>
          </span>
          <span class="ml-auto flex items-center gap-2 font-display text-base uppercase">
            <span class="sr-only lg:not-sr-only">{{ t('nav.pokedex') }}</span><Icon name="arrow-right" />
          </span>
        </RouterLink>
      </div>
      <WhosThat :game="last?.slug ?? 'national'" />
    </div>

    <CartridgeShelf :current="last?.slug" :to="(slug) => `/${slug}/pokedex`" @pick="prefs.choose" />
  </div>
</template>
