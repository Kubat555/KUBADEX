<script setup>
// 404: an unknown address (catch-all route) or an unknown Pokémon (PokemonView renders it in place). Kecleon is translucent:
// it takes the colour of whatever game the band has.
import { useI18n } from 'vue-i18n'
import kecleon from '../assets/shell/kecleon.avif'
import { wordEm } from '../lib/titleSize'
import { usePrefsStore } from '../stores/prefs'
import Btn from '../components/ui/Btn.vue'
import Icon from '../components/ui/Icon.vue'

const { t } = useI18n()
const prefs = usePrefsStore()
</script>

<template>
  <!-- as high as <main>, whose lower part lies under the edge of the screen by the height of the header -->
  <section class="on-stripes flex min-h-svh overflow-clip sm:pb-(--header)">
    <div class="wrap flex flex-col gap-2 pt-8.5 pb-5.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:py-13">
      <div class="@container flex min-w-0 flex-col items-start gap-4.5 sm:flex-1 lg:gap-6.5">
        <!-- narrow enough for one word a line -->
        <h1
          class="title-fit max-w-[2.6em] font-display leading-[0.8] tracking-[-0.01em] [--max:clamp(6.25rem,13.6vw,12.25rem)]"
          :style="{ '--em': wordEm(t('errors.notFound')) }"
        >{{ t('errors.notFound') }}</h1>
        <p class="max-w-[17em] text-[1.0625rem] leading-[1.45] font-medium text-pretty lg:text-[1.3125rem]">{{ t('errors.notFoundHint') }}</p>
        <Btn primary :to="`/${prefs.current}/pokedex`" class="max-w-full whitespace-normal!">{{ t('errors.toPokedex') }}<Icon name="arrow-right" /></Btn>
      </div>
      <img :src="kecleon" alt="" width="700" height="768" class="h-auto w-82.5 max-w-full self-end sm:w-[44.5vw] sm:max-w-160 sm:shrink-0 sm:self-center xl:mr-5" />
    </div>
  </section>
</template>
