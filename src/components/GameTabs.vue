<script setup>
// The same page in the five Gen 3 games, with its filters. A click replaces the history entry, like a filter does.
import { useRoute } from 'vue-router'
import { GAMES, GAME_ORDER } from '../data/games'
import { sameRouteIn } from '../lib/paths'

defineProps({
  game: { type: String, required: true },
  /** games that have data — the others get a dashed outline but stay readable and clickable */
  active: { type: Array, default: null },
})

const route = useRoute()
</script>

<template>
  <div class="flex flex-wrap gap-1.5">
    <RouterLink
      v-for="v in GAME_ORDER" :key="v"
      :to="sameRouteIn(route, v)"
      replace
      :data-game="v"
      class="inline-flex h-8 items-center rounded-lg border px-3 font-display text-base leading-none tracking-[1px] transition-colors duration-(--dur-1) active:translate-y-px"
      :class="game === v
        ? 'border-game bg-game text-game-on'
        : active && !active.includes(v)
          ? 'border-dashed border-line text-dim hover:border-line-strong hover:text-ink'
          : 'border-line-strong text-muted hover:text-ink'"
    >{{ GAMES[v].label }}</RouterLink>
  </div>
</template>
