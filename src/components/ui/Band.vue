<script setup>
// The head of a page: a band of the game's colour as wide as the window, with a huge title and a Pokémon that looks out of it.
// Slots: the text under the title (default), `below` it (the tabs of a list), `side`: at the right end from 1024px, on narrower
// screens under everything else (the covers of the games, a field).
import { onActivated, ref, watch } from 'vue'
import { artUrl } from '../../lib/api'
import { wordEm } from '../../lib/titleSize'

const props = defineProps({
  title: { type: String, required: true },
  art: { type: String, default: null }, // slug of a Pokémon or a form
  /**
   * Size and place of the picture, instead of the usual ones: every artwork has other empty edges. They count from the edges
   * of the `wrap`. By default there is no picture from 1024 to 1279px beside a `side`: the title and the side need the place.
   */
  artClass: { type: String, default: null },
})

const isBroken = ref(false) // the picture did not load: the band is whole without it
const tryAgain = () => { isBroken.value = false }
watch(() => props.art, tryAgain)
onActivated(tryAgain) // a page that is kept is shown anew
</script>

<template>
  <section class="on-stripes relative">
    <!-- Only the picture is cut off by the band: a list that opens from a field in it hangs over the page. -->
    <div v-if="art && !isBroken" aria-hidden="true" class="pointer-events-none absolute inset-0 overflow-clip">
      <div class="wrap relative h-full">
        <img
          :src="artUrl(art)"
          alt=""
          width="475"
          height="475"
          class="absolute aspect-square max-w-none select-none"
          :class="artClass ?? ($slots.side
            ? 'top-3 -right-7 w-44 sm:right-6 sm:w-60 lg:max-xl:hidden xl:top-5 xl:right-122 xl:w-72 min-[90rem]:top-4 min-[90rem]:right-134 min-[90rem]:w-95'
            : 'top-3 -right-7 w-44 sm:right-6 sm:w-60 lg:top-4 lg:right-16 lg:w-80 xl:right-22 xl:w-95')"
          @error="isBroken = true"
        />
      </div>
    </div>

    <div class="wrap relative flex flex-col gap-5 pt-6.5 pb-6 lg:flex-row lg:items-end lg:justify-between lg:gap-8 lg:pt-12 lg:pb-10">
      <div class="flex min-w-0 flex-col gap-3 lg:flex-1 lg:gap-4">
        <div class="@container w-full max-w-140">
          <h1
            class="title-fit font-display leading-[0.8] tracking-[-0.01em] [--max:clamp(5.5rem,10.4vw,9.375rem)]"
            :style="{ '--em': wordEm(title) }"
          >{{ title }}</h1>
        </div>
        <p
          v-if="$slots.default"
          class="text-base leading-[1.45] font-medium sm:max-w-115 lg:text-[1.1875rem]"
          :class="{ 'max-w-62.5': art }"
        ><slot /></p>
        <div v-if="$slots.below" class="mt-1.5"><slot name="below" /></div>
      </div>
      <div v-if="$slots.side" class="lg:shrink-0"><slot name="side" /></div>
    </div>
  </section>
</template>
