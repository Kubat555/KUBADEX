<script setup>
// All games as cartridges on a shelf: National, then the generations. A pair of versions shares a board, and every
// cartridge is one link. The home page and the dialog that changes the game show the same shelf.
import { useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { CARTRIDGES } from '../lib/cartridges'
import CartridgeArt from './CartridgeArt.vue'

defineProps({
  /** slug of the marked game, null = none */
  current: { type: String, default: null },
  /** the link of a cartridge: slug → path or location */
  to: { type: Function, required: true },
})
const emit = defineEmits(['pick'])

const { t } = useI18n()
const id = useId() // the page and the dialog can both have a shelf

const PLATFORMS = { gb: 'Game Boy', gbc: 'Game Boy Color', gba: 'Game Boy Advance', ds: 'Nintendo DS', '3ds': 'Nintendo 3DS', switch: 'Nintendo Switch' }
const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']

const unique = (values) => [...new Set(values)]

// `boards`: the cartridges that stand together, those of one version group. National has the group of Scarlet and Violet,
// but it is no pair of theirs.
const national = CARTRIDGES.filter(({ slug }) => slug === 'national')
const games = CARTRIDGES.filter(({ slug }) => slug !== 'national')
const sections = [
  { key: 'all', boards: [national] },
  ...unique(games.map(({ gen }) => gen)).map((gen) => {
    const own = games.filter((game) => game.gen === gen)
    return {
      key: gen,
      numeral: NUMERALS[gen - 1],
      platforms: unique(own.map(({ platform }) => PLATFORMS[platform])).join(' · '),
      boards: unique(own.map(({ vg }) => vg)).map((vg) => own.filter((game) => game.vg === vg)),
    }
  }),
]
</script>

<template>
  <div class="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-6 lg:grid-cols-[repeat(2,minmax(0,1fr))] lg:gap-y-8">
    <section v-for="{ key, numeral, platforms, boards } in sections" :key="key" :aria-labelledby="`${id}-${key}`">
      <h2 :id="`${id}-${key}`" class="mb-2 flex items-baseline gap-2.5">
        <span class="font-display text-base leading-5 tracking-[1px] text-ink uppercase">{{ numeral ? t('shelf.generation', { n: numeral }) : t('shelf.all') }}</span>
        <span v-if="platforms" class="text-xs text-dim">{{ platforms }}</span>
      </h2>
      <div class="flex flex-wrap gap-x-2 gap-y-3 sm:gap-4">
        <ul v-for="board in boards" :key="board[0].slug" class="flex">
          <li v-for="{ slug, name } in board" :key="slug">
            <RouterLink
              :to="to(slug)"
              :aria-current="slug === current ? 'true' : undefined"
              class="group block w-15.5 rounded-sm text-center text-xs leading-3.5 text-ink sm:w-21"
              :class="{ 'font-semibold': slug === current }"
              @click="emit('pick', slug)"
            >
              <CartridgeArt :game="slug" class="mx-auto transition-[translate] duration-(--dur-2) group-hover:-translate-y-1" />
              <span aria-hidden="true" class="mb-1.5 block h-1 border-b-2" :class="slug === current ? 'border-dex/60 bg-dexglow' : 'border-line bg-line2'" />
              {{ name }}
            </RouterLink>
          </li>
        </ul>
        <p v-if="!numeral" class="max-w-64 min-w-0 flex-1 self-center text-sm text-pretty text-muted">{{ t('shelf.allHint') }}</p>
      </div>
    </section>
  </div>
</template>
