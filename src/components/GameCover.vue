<script setup>
// The square cover of a game, as wide as its parent; National has a Poké Ball. Decoration: the name of the game must be
// written next to it. Until the picture is there, and if it does not come, the tile has the colour and the name of the game;
// too narrow for the name, it has the short code.
import { computed, ref } from 'vue'
import { cartridge } from '../lib/cartridges'
import { coverUrl } from '../lib/covers'
import { lineEm } from '../lib/titleSize'

const props = defineProps({
  game: { type: String, required: true },
})

const url = computed(() => coverUrl(props.game))
const failedUrl = ref(null)

// The name fills 84% of the tile. CSS writes it, so that the page does not have it twice for a reader or a search.
const WIDTH = 0.84
const label = computed(() => {
  const { name, short } = cartridge(props.game)
  return {
    'data-name': name,
    'data-code': short,
    style: { '--name-em': twoLinesEm(name) / WIDTH, '--code-em': lineEm(short) / WIDTH },
  }
})

/** The width in em of a name in one line or two, broken where they are shortest. */
function twoLinesEm(name) {
  const words = name.split(' ')
  const line = (from, to) => lineEm(words.slice(from, to).join(' '))
  return Math.min(...words.map((_, i) => Math.max(line(0, i), line(i))))
}
</script>

<template>
  <span aria-hidden="true" class="@container relative block aspect-square w-full overflow-hidden rounded-[5px] bg-field" :data-game="game">
    <svg v-if="game === 'national'" viewBox="0 0 32 32" class="block size-full bg-[#e5391f] p-[19%]">
      <circle cx="16" cy="16" r="15" fill="#fff" />
      <path d="M1 16a15 15 0 0130 0z" fill="#ff5a3c" />
      <path d="M1 16h30" stroke="#14171f" stroke-width="3" />
      <circle cx="16" cy="16" r="15" fill="none" stroke="#14171f" stroke-width="2" />
      <circle cx="16" cy="16" r="4.5" fill="#fff" stroke="#14171f" stroke-width="2.5" />
    </svg>
    <template v-else>
      <span class="label title-fit absolute inset-0 flex items-end p-[8%] font-display text-white" v-bind="label" />
      <img
        v-if="url && url !== failedUrl"
        loading="lazy"
        fetchpriority="low"
        decoding="async"
        :src="url"
        alt=""
        width="300"
        height="300"
        class="absolute inset-0 size-full"
        @error="failedUrl = url"
      />
    </template>
  </span>
</template>

<style scoped>
.label { --max: 40cqi; --em: var(--name-em); }
.label::before { content: attr(data-name); }
@container (width < 60px) {
  .label { --max: 60cqi; --em: var(--code-em); align-items: center; justify-content: center; padding: 0; }
  .label::before { content: attr(data-code); }
}
</style>
