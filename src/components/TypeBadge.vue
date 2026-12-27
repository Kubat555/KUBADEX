<script setup>
import { useI18n } from 'vue-i18n'

// White on the colour of the type. On a band it has a dark frame (`--badge-ring` of `on-*` in main.css), but only in a game
// whose field is nearly of the same colour: there the plate would be lost.
defineProps({
  type: { type: String, required: true },
  size: { type: String, default: 'md' }, // sm | md
})

const { t } = useI18n()
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center rounded-md font-body leading-none font-semibold whitespace-nowrap text-white"
    :data-type="type"
    :class="size === 'sm' ? 'px-2.75 py-1.75 text-sm' : 'px-4 py-2.5 text-base'"
    :style="{ background: `var(--color-type-${type})` }"
  >{{ t('types.' + type) }}</span>
</template>

<style scoped>
/* Every type whose colour is less than 4.5 away from `field` or `stripe` of a game (distance in OKLab, times 100); from about 5 on
   the edge of the plate is seen without a frame. To be measured again when a colour of a type or of a game changes. */
:is([data-game="silver"], [data-game="soulsilver"], [data-game="platinum"], [data-game="white"]) [data-type="normal"],
:is([data-game="firered"], [data-game="white-2"], [data-game="ultra-sun"]) [data-type="fire"],
:is([data-game="blue"], [data-game="sapphire"], [data-game="diamond"], [data-game="black-2"], [data-game="ultra-moon"]) [data-type="water"],
:is([data-game="yellow"], [data-game="gold"], [data-game="heartgold"], [data-game="lets-go-eevee"]) [data-type="electric"],
:is([data-game="emerald"], [data-game="leafgreen"], [data-game="legends-za"]) [data-type="grass"],
:is([data-game="crystal"], [data-game="brilliant-diamond"]) [data-type="ice"],
:is([data-game="ruby"], [data-game="shield"]) [data-type="fighting"],
[data-game="violet"] [data-type="poison"],
:is([data-game="yellow"], [data-game="gold"], [data-game="heartgold"], [data-game="sun"], [data-game="lets-go-pikachu"], [data-game="lets-go-eevee"]) [data-type="ground"],
[data-game="diamond"] [data-type="flying"],
[data-game="leafgreen"] [data-type="bug"],
:is([data-game="silver"], [data-game="soulsilver"], [data-game="platinum"]) [data-type="steel"] { box-shadow: 0 0 0 3px var(--badge-ring); }
</style>
