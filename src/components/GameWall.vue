<script setup>
// All games as covers on one wall: every generation begins with a tile of its own, National is the last one. That makes 48
// tiles, so rows of 4, 6, 8 and 12 have no hole. The home page and the window that changes the game show the same wall; its
// columns, gaps and the size of the names are the classes that they give it.
import { useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { CARTRIDGES } from '../lib/cartridges'
import GameCover from './GameCover.vue'

defineProps({
  /** slug of the marked game, null = none */
  current: { type: String, default: null },
  /** the link of a game: slug → path or location */
  to: { type: Function, required: true },
})
const emit = defineEmits(['pick'])

const { t } = useI18n()
const id = useId() // the page and the window can both have a wall

const PLATFORMS = { gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance', ds: 'Nintendo DS', '3ds': 'Nintendo 3DS', switch: 'Nintendo Switch' }
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']

const generations = NUMERALS.map((numeral, i) => {
  const games = CARTRIDGES.filter(({ slug, gen }) => gen === i + 1 && slug !== 'national')
  return { numeral, games, platforms: [...new Set(games.map(({ platform }) => PLATFORMS[platform]))] }
})
const sections = [...generations, { games: CARTRIDGES.filter(({ slug }) => slug === 'national') }]

// Generation VII is on two consoles: "3DS and Switch"
const platformText = ([one, other]) =>
  (other ? t('shelf.platforms', [one, other].map((name) => name.replace('Nintendo ', ''))) : one)
</script>

<template>
  <div class="grid">
    <section
      v-for="{ numeral, platforms, games } in sections" :key="numeral ?? 'all'"
      class="contents"
      :aria-labelledby="numeral && `${id}-${numeral}`"
      :aria-label="numeral ? undefined : t('shelf.all')"
    >
      <h3 v-if="numeral" :id="`${id}-${numeral}`" class="@container relative aspect-square w-full self-start overflow-hidden rounded-[5px] bg-control">
        <!-- cqi: a console keeps to two lines and the numeral above it to the tile, whatever the font of the browser -->
        <span class="flex h-full flex-col justify-between p-[8cqi] @min-[120px]:p-[14px]">
          <span class="sr-only">{{ t('shelf.generation', { n: numeral }) }}</span>
          <span aria-hidden="true" class="font-display text-[min(5.75rem,46cqi,105cqi-34px)] leading-[0.8] text-accent @min-[120px]:text-[min(5.75rem,61cqi,105cqi-64px)]">{{ numeral }}</span>
          <span class="text-[min(0.8125rem,17cqi)] leading-[1.2] font-semibold @min-[120px]:text-[min(0.875rem,12.5cqi)]">{{ platformText(platforms) }}</span>
        </span>
      </h3>
      <ul class="contents">
        <li v-for="{ slug, name } in games" :key="slug" class="@container min-w-0">
          <!-- The strip under it (`after`) keeps the mouse on a tile that has risen: without it the lower edge would flicker. -->
          <RouterLink
            :to="to(slug)"
            :aria-current="slug === current ? 'true' : undefined"
            class="lift relative block scroll-my-2 rounded-[5px] after:absolute after:inset-x-0 after:top-full after:h-1"
            :class="slug === current ? 'font-bold text-accent focus-visible:outline-offset-[6px]' : 'font-medium text-white'"
            @click="emit('pick', slug)"
          >
            <span class="relative block">
              <!-- `label`: the name on the tile while there is no picture, it stands above the strip -->
              <GameCover :game="slug" :class="slug === current && 'ring-4 ring-accent [&_.label]:pb-[calc(8%+1.1rem)]'" />
              <!-- the same as aria-current, for the eyes -->
              <span
                v-if="slug === current"
                aria-hidden="true"
                class="absolute inset-x-0 bottom-0 rounded-b-[5px] bg-accent pt-[3px] pb-px text-center text-[min(0.75rem,18cqi)] leading-[1.2] font-bold text-on-light"
              >{{ t('home.yourGame') }}</span>
            </span>
            <!-- 19cqi: with a large font in the browser the longest word still fits -->
            <span class="mt-[0.5em] block text-[min(1em,19cqi)] leading-[1.2] text-balance">{{ slug === 'national' ? t('shelf.national') : name }}</span>
          </RouterLink>
        </li>
      </ul>
    </section>
  </div>
</template>
