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
      art-class="top-22 -right-5 w-30 min-[23rem]:top-5 min-[23rem]:-right-11 min-[23rem]:w-37 sm:top-1 sm:right-8 sm:w-48 lg:-top-1 lg:right-12 lg:w-80 xl:right-22 xl:w-87"
    >{{ t('settings.saved') }}</Band>

    <section class="wrap flex flex-col gap-4.5 pt-6.5 pb-10 lg:gap-7 lg:pt-12 lg:pb-16" aria-labelledby="motion">
      <div class="flex flex-col gap-2.5 md:flex-row md:items-end md:justify-between md:gap-6">
        <h2 id="motion" class="font-display text-[3.5rem] lg:text-[5.5rem]">{{ t('settings.motion') }}</h2>
        <p id="motion-hint" class="text-base leading-snug text-soft lg:text-lg">{{ t('settings.motionHint') }}</p>
      </div>

      <div role="radiogroup" aria-labelledby="motion" aria-describedby="motion-hint" class="grid gap-3.5 md:grid-cols-3 md:gap-4">
        <label
          v-for="{ value, label, hint, type } in MOTIONS" :key="value"
          class="group on-panel press relative flex cursor-pointer flex-col overflow-hidden rounded-[10px] has-checked:ring-4 has-checked:ring-accent has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(color:--ring) has-checked:has-focus-visible:outline-offset-6"
        >
          <input v-model="prefs.motion" type="radio" name="motion" :value="value" class="sr-only" />

          <!-- drawn from the middle, so that it fits any width; `--k`: sprites ×2, ×3 from 1280px. A picture, so all in px -->
          <span aria-hidden="true" class="relative block h-[156px] overflow-hidden [--k:2] xl:h-[300px] xl:[--k:3]" :style="{ background: `var(--color-type-${type})` }">
            <span v-if="value === 'system'" class="absolute bottom-[16px] left-1/2 flex -translate-x-1/2 flex-col items-center xl:bottom-[34px]">
              <span class="flex h-[112px] w-[176px] items-center justify-center rounded-[9px] border-7 border-on-light bg-[#d5ecf6] xl:h-[206px] xl:w-[280px] xl:rounded-[14px] xl:border-11">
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
          <span class="grid grow grid-cols-[minmax(0,1fr)_auto] content-start items-center gap-x-3.5 gap-y-2 px-4 pt-4 pb-4.5 xl:gap-y-3 xl:px-6.5 xl:pt-6 xl:pb-7">
            <span class="@container">
              <span class="title-fit block font-display leading-[0.8] [--max:2.75rem] group-has-checked:text-accent xl:[--max:4rem]" :style="{ '--em': widest }">{{ t(label) }}</span>
            </span>
            <span class="col-start-1 row-start-2 text-[0.9375rem] leading-[1.4] font-medium max-[90rem]:col-span-2 xl:text-[1.0625rem]">{{ t(hint) }}</span>
            <span aria-hidden="true" class="invisible col-start-2 row-start-1 grid size-10 place-items-center rounded-lg bg-accent text-on-light group-has-checked:visible min-[90rem]:row-span-2 xl:size-12">
              <Icon name="check" :size="26" />
            </span>
          </span>
        </label>
      </div>
    </section>
  </div>
</template>

<style scoped>
.sprite { width: calc(64px * var(--k)); height: calc(64px * var(--k)); max-width: none; }
.centred { position: absolute; left: calc(50% - 32px * var(--k)); }
/* the one in front stands left of the middle, the others follow it; a margin, because `translate` would blur the pixels */
.trail { --apart: 0.4; margin-left: calc(64px * var(--k) * var(--apart) * (var(--step) - 1.2)); }
@media (width >= 48rem) { .trail { --apart: 0.26; } }
@media (width >= 80rem) { .trail { --apart: 0.3; } }
</style>
