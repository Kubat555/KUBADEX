<script setup>
// Phone (< 640px) menu: the tabs at the lower edge, above the home indicator, and "More", which is the whole screen: a tile
// for every other entry, each with the Pokémon of its page, over the same tabs.
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import blaziken from '../assets/shell/blaziken.webp'
import latios from '../assets/shell/latios.webp'
import manectric from '../assets/shell/manectric.webp'
import porygon2 from '../assets/shell/porygon2.webp'
import rayquaza from '../assets/shell/rayquaza.webp'
import swellow from '../assets/shell/swellow.webp'
import { useNavLinks } from '../composables/useNavLinks'
import { lineEm } from '../lib/titleSize'
import BottomTabs from './BottomTabs.vue'
import Sheet from './ui/Sheet.vue'

const emit = defineEmits(['search'])

const TILES = {
  moves: { sprite: manectric, type: 'electric' },
  ev: { sprite: swellow, type: 'flying' },
  compare: { sprite: blaziken, type: 'fire' },
  team: { sprite: latios, type: 'psychic' },
  home: { sprite: rayquaza, type: 'grass' },
  settings: { sprite: porygon2, type: 'normal' },
}

const { t } = useI18n()
const { tools, to } = useNavLinks()
const names = computed(() => [...tools.value.filter((name) => name !== 'map' && name !== 'bosses'), 'home', 'settings'])
// all names in one size, that of the longest
const widest = computed(() => Math.max(...names.value.map((name) => lineEm(t(`nav.${name}`)))))

// leaving the page another way (Back, a link elsewhere) closes "More" too, as it does the search palette;
// a query-only change (a filter or search text written to the URL) is not leaving it
const isOpen = ref(false)
const route = useRoute()
watch(() => route.path, () => (isOpen.value = false))
</script>

<template>
  <BottomTabs class="fixed inset-x-0 bottom-0 z-40 sm:hidden" @search="emit('search')" @more="isOpen = true" />

  <!-- `phone` in rem, as the class that hides the bar; `hidden`: what a sheet draws in place on wider screens is not needed -->
  <Sheet
    full
    phone="(width < 40rem)"
    class="hidden"
    :open="isOpen"
    :title="t('nav.more')"
    :close-label="t('common.close')"
    @close="isOpen = false"
  >
    <ul class="tiles grid flex-1 gap-3" :class="{ few: names.length === 2 }">
      <li v-for="name in names" :key="name">
        <RouterLink
          :to="to[name]"
          class="tile on-tile press @container flex h-full flex-col justify-between overflow-hidden rounded-[10px] aria-[current]:ring-4 aria-[current]:ring-accent aria-[current]:focus-visible:outline-offset-6"
          :style="{ '--tile': `var(--color-type-${TILES[name].type})` }"
          @click="isOpen = false"
        >
          <span class="title-fit font-display leading-[0.8] whitespace-nowrap" :style="{ '--em': widest }">{{ t(`nav.${name}`) }}</span>
          <img :src="TILES[name].sprite" alt="" width="64" height="64" class="pixelated size-(--sprite) shrink-0 self-center" />
        </RouterLink>
      </li>
    </ul>
    <template #footer>
      <BottomTabs more @search="emit('search')" @more="isOpen = false" @leave="isOpen = false" />
    </template>
  </Sheet>
</template>

<style scoped>
/* Six tiles in two columns, or two under each other, that fill the screen; the sprites are as large as its height allows, in
   whole pixels of the screen. */
.tiles {
  --max: 2.5625rem;
  --sprite: 64px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: minmax(min-content, 1fr);
}
.tile { padding: 0.875rem 0.75rem 0.625rem; }
@media (height >= 660px) and (resolution >= 2dppx) { .tiles { --sprite: 96px; } }
@media (height >= 770px) {
  .tiles { --sprite: 128px; }
  .tile { padding: 1rem 0.75rem 0.75rem; }
}

.few { --max: 4rem; --sprite: 128px; grid-template-columns: minmax(0, 1fr); }
@media (height >= 740px) { .few { --sprite: 192px; } }
</style>
