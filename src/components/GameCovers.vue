<script setup>
// The same page in the five Gen 3 games, by their covers. A click replaces the history entry, like a filter does, so the
// filters and the place on the page stay.
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { cartridge, GEN3_GAMES } from '../lib/cartridges'
import { sameRouteIn } from '../lib/paths'
import GameCover from './GameCover.vue'

defineProps({
  game: { type: String, required: true },
  /** the covers of the games that are not among these are dimmed, but can be chosen too */
  active: { type: Array, default: null },
})

const { t } = useI18n()
const route = useRoute()
</script>

<template>
  <nav :aria-label="t('switcher.title')" class="grid grid-cols-[repeat(5,minmax(0,62px))] gap-[8px] sm:grid-cols-[repeat(5,minmax(0,76px))] sm:gap-[12px]">
    <RouterLink
      v-for="slug in GEN3_GAMES" :key="slug"
      :to="sameRouteIn(route, slug)"
      replace
      :aria-current="slug === game ? 'page' : undefined"
      class="group @container flex min-w-0 flex-col items-center gap-[7px] rounded-[5px] text-white active:translate-y-px"
      :class="slug === game ? 'font-bold focus-visible:outline-offset-[6px]' : 'font-medium'"
    >
      <GameCover
        :game="slug"
        class="group-hover:brightness-108"
        :class="slug === game ? 'ring-4 ring-accent' : active && !active.includes(slug) && 'opacity-55'"
      />
      <!-- 24cqi: with a large font in the browser the names do not touch each other -->
      <span class="text-[min(0.78rem,24cqi)] leading-[1.2] whitespace-nowrap sm:text-[min(0.875rem,24cqi)]">{{ cartridge(slug).name }}</span>
    </RouterLink>
  </nav>
</template>
