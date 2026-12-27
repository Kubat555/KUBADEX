<script setup>
// One of a boss's team: sprite, name and level on the colour of its type.
import { useI18n } from 'vue-i18n'
import { lineEm } from '../lib/titleSize'
import GameSprite from './ui/GameSprite.vue'

defineProps({
  to: { type: String, required: true },
  name: { type: String, required: true },
  level: { type: Number, required: true },
  row: { type: Object, default: null }, // of eraRows(); until it is loaded there is no colour and no sprite, but their place
  spriteSet: { type: String, required: true },
  scale: { type: Number, default: 2 }, // of the sprite
  size: { type: Number, default: 25 }, // px of the name
  height: { type: Number, default: 188 },
  /** name and level at the two ends of a wide tile */
  isWide: { type: Boolean, default: false },
  /** on the colour of the champion: a darker plate of that */
  isShade: { type: Boolean, default: false },
})

const { t } = useI18n()
</script>

<template>
  <RouterLink
    :to="to"
    class="press @container flex min-w-0 flex-col items-center justify-between overflow-hidden rounded-lg text-white"
    :class="[isShade ? 'bg-black/30' : row ? 'on-tile' : 'bg-panel', scale === 1 ? 'pt-0.5 pb-2.25' : 'pt-1 pb-3']"
    :style="{ '--tile': row && `var(--color-type-${row.types[0]})`, minHeight: `${height}px` }"
  >
    <span class="flex flex-1 items-center">
      <GameSprite v-if="row" :set="spriteSet" :slug="row.slug" :box="scale * 64" />
      <span v-else class="block" :style="{ width: `${scale * 64}px`, height: `${scale * 64}px` }" />
    </span>
    <span class="flex" :class="isWide ? 'w-full items-baseline justify-between gap-3 px-3.5 pb-1' : 'flex-col items-center gap-1.5'">
      <span
        class="font-display leading-[0.85] whitespace-nowrap"
        :style="{ fontSize: `min(${size / 16}rem, (100cqi - ${isWide ? 120 : 8}px) / ${lineEm(name)})` }"
      >{{ name }}</span>
      <span class="leading-none font-semibold whitespace-nowrap" :class="isWide ? 'text-[min(1.125rem,5.5cqi)]' : scale === 1 ? 'text-[min(0.8125rem,17cqi)]' : 'text-[min(0.875rem,17cqi)]'">{{ t('bosses.level', { n: level }) }}</span>
    </span>
  </RouterLink>
</template>
