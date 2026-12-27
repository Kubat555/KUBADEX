<script setup>
// One choice so far, how much of the site moves; a Pokémon shows each answer.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import jolteon from '../assets/shell/jolteon.webp'
import porygon2 from '../assets/shell/porygon2.webp'
import snorlax from '../assets/shell/snorlax.webp'
import { lineEm } from '../lib/titleSize'
import { usePrefsStore } from '../stores/prefs'
import Band from '../components/ui/Band.vue'
import Icon from '../components/ui/Icon.vue'

const { t } = useI18n()
const prefs = usePrefsStore()

const MOTIONS = [
  { value: 'system', label: 'settings.motionSystem', hint: 'settings.motionSystemHint', type: 'water' },
  { value: 'reduce', label: 'settings.motionReduce', hint: 'settings.motionReduceHint', type: 'normal' },
  { value: 'full', label: 'settings.motionFull', hint: 'settings.motionFullHint', type: 'electric' },
]
// all three names in one size, that of the longest
const widest = computed(() => Math.max(...MOTIONS.map(({ label }) => lineEm(t(label)))))
</script>

<template>
  <div>
    <Band
      :title="t('nav.settings')"
      art="porygon"
      art-class="art-settings"
    >{{ t('settings.saved') }}</Band>

    <section class="wrap flex flex-col gap-4.5 pt-6.5 pb-10 lg:gap-7 lg:pt-12 lg:pb-16" aria-labelledby="motion">
      <div class="flex flex-col gap-2.5 md:flex-row md:items-end md:justify-between md:gap-6">
        <h2 id="motion" class="font-display text-[3.5rem] lg:text-[5.5rem]">{{ t('settings.motion') }}</h2>
        <p id="motion-hint" class="text-base leading-snug text-soft lg:text-lg">{{ t('settings.motionHint') }}</p>
      </div>

      <div role="radiogroup" aria-labelledby="motion" aria-describedby="motion-hint" class="grid gap-3.5 md:grid-cols-3 md:gap-4">
        <label
          v-for="{ value, label, hint, type } in MOTIONS" :key="value"
          class="card group on-panel press relative flex cursor-pointer flex-col overflow-hidden rounded-[10px]"
        >
          <input v-model="prefs.motion" type="radio" name="motion" :value="value" class="sr-only" />

          <!-- drawn from the middle, so that it fits any width; `--k`: sprites ×2, ×3 from 1280px. A picture, so all in px -->
          <span aria-hidden="true" class="relative block h-[156px] overflow-hidden [--k:2] xl:h-[300px] xl:[--k:3]" :style="{ background: `var(--color-type-${type})` }">
            <span v-if="value === 'system'" class="absolute bottom-[16px] left-1/2 flex -translate-x-1/2 flex-col items-center xl:bottom-[34px]">
              <span class="screen flex items-center justify-center">
                <img :src="porygon2" alt="" class="sprite pixelated" />
              </span>
              <span class="h-[9px] w-[218px] rounded-b-[10px] bg-on-light xl:h-[14px] xl:w-[350px]" />
            </span>
            <img v-else-if="value === 'reduce'" :src="snorlax" alt="" class="sprite centred pixelated bottom-[14px] xl:bottom-[46px]" />
            <template v-else>
              <img
                v-for="n in 4" :key="n"
                :src="jolteon"
                alt=""
                class="trail sprite centred pixelated bottom-[14px] xl:bottom-[48px]"
                :style="{ '--step': 4 - n, opacity: [0.13, 0.28, 0.5, 1][n - 1] }"
              />
            </template>
          </span>

          <!-- the check mark never moves the text: its place is always kept, and up to 1440px it is beside the name only -->
          <span class="words grid grow content-start items-center">
            <span class="@container">
              <span class="title-fit block font-display leading-[0.8] [--max:2.75rem] group-has-checked:text-accent xl:[--max:4rem]" :style="{ '--em': widest }">{{ t(label) }}</span>
            </span>
            <span class="col-start-1 row-start-2 text-[0.9375rem] leading-[1.4] font-medium max-[90rem]:col-span-2 xl:text-[1.0625rem]">{{ t(hint) }}</span>
            <span aria-hidden="true" class="mark grid size-10 place-items-center rounded-lg bg-accent text-on-light">
              <Icon name="check" :size="26" />
            </span>
          </span>
        </label>
      </div>
    </section>
  </div>
</template>

<style>
/* The place of the picture in the band, counted from the edges of the `wrap`. */
.art-settings {
  top: 5.5rem; right: -1.25rem; width: 7.5rem;
  @media (width >= 23rem) { top: 1.25rem; right: -3.375rem; width: 9.25rem; }
  @media (width >= 40rem) { top: 0.25rem; right: 2rem; width: 12rem; }
  @media (width >= 64rem) { top: -0.25rem; right: 3rem; width: 20rem; }
  @media (width >= 80rem) { right: 5.5rem; width: 21.75rem; }
}
</style>

<style scoped>
.card:has(:checked) { box-shadow: 0 0 0 4px var(--color-accent); }
.card:has(:focus-visible) { outline: 3px solid var(--ring); outline-offset: 2px; }
.card:has(:checked):has(:focus-visible) { outline-offset: 6px; }
.screen {
  height: 112px; width: 176px; border-radius: 9px; border: 7px solid var(--color-on-light); background: #d5ecf6;
  @media (width >= 80rem) { height: 206px; width: 280px; border-radius: 14px; border-width: 11px; }
}
.words {
  grid-template-columns: minmax(0, 1fr) auto; column-gap: 0.875rem; row-gap: 0.5rem; padding-inline: 1rem; padding-top: 1rem; padding-bottom: 1.125rem;
  @media (width >= 80rem) { row-gap: 0.75rem; padding-inline: 1.625rem; padding-top: 1.5rem; padding-bottom: 1.75rem; }
}
.mark {
  visibility: hidden; grid-column: 2; grid-row: 1;
  @media (width >= 80rem) { width: 3rem; height: 3rem; }
  @media (width >= 90rem) { grid-row: 1 / span 2; }
}
.card:has(:checked) .mark { visibility: visible; }

.sprite { width: calc(64px * var(--k)); height: calc(64px * var(--k)); max-width: none; }
.centred { position: absolute; left: calc(50% - 32px * var(--k)); }
/* the one in front stands left of the middle, the others follow it; a margin, because `translate` would blur the pixels */
.trail { --apart: 0.4; margin-left: calc(64px * var(--k) * var(--apart) * (var(--step) - 1.2)); }
@media (width >= 48rem) { .trail { --apart: 0.26; } }
@media (width >= 80rem) { .trail { --apart: 0.3; } }
</style>
