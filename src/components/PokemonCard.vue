<script>
import { spriteSlot } from '../lib/spriteSets'

/**
 * Height of a card in px, whole: the grid needs it before the card is drawn. The texts and the space around them grow with
 * `rem`, the font size of the page (16, or what the user has set in the browser), the sprite does not. `compact` is the card
 * of a grid with two columns, `hasSubline` one with a line for the form. A change of the markup below changes these numbers.
 */
export const cardHeight = (spriteSet, hasSubline, rem, compact) => (
  Math.ceil(rem * ((compact ? 6.125 : 7.5) + (hasSubline ? 1.25 : 0))) + spriteSlot(spriteSet).height
)

// Without hover nobody sees the shiny sprites, so they are not loaded there.
const canHover = window.matchMedia?.('(hover: hover)').matches ?? false
</script>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { cartridge } from '../lib/cartridges'
import { nameOf, sublineOf } from '../lib/names'
import { pokemonPath } from '../lib/paths'
import { lineEm } from '../lib/titleSize'
import { dexNo } from '../lib/utils'
import GameSprite from './ui/GameSprite.vue'
import Icon from './ui/Icon.vue'

const props = defineProps({
  pokemon: { type: Object, required: true }, // a row of eraRows()
  number: { type: Number, default: null }, // in the dex on screen; none for a found Pokémon that is not in it
  game: { type: String, required: true },
  hasSubline: { type: Boolean, default: false }, // the cards of this list have a line for the form, empty for the default one
})

const { t } = useI18n()

const spriteSet = computed(() => cartridge(props.game).spriteSet)
const slot = computed(() => spriteSlot(spriteSet.value))
// Pictures of 3D models have no shiny layer: one screen of them weighs 260–320 KB.
const hasShinyLayer = computed(() => canHover && slot.value.isPixelArt && slot.value.hasShiny)

const fieldStyle = computed(() => ({
  '--tile': `var(--color-type-${props.pokemon.types[0]})`,
  '--slot': `${slot.value.height}px`,
}))
</script>

<template>
  <RouterLink
    :to="pokemonPath(game, pokemon)"
    class="group lift relative flex min-w-0 flex-col overflow-hidden rounded-lg bg-panel text-white"
  >
    <!-- The slot of a sprite can be a few px wider than the card on a small phone: it is centred, its edges are empty.
         The shiny sprite has the same outline as the normal one, lies on it and loads with it: hovering shows it at once. -->
    <div
      class="on-tile relative flex h-[calc(var(--slot)+1.625rem)] shrink-0 items-end justify-center sm:h-[calc(var(--slot)+2.5rem)]"
      :style="fieldStyle"
    >
      <span class="num absolute font-display! normal-nums! top-2.25 left-2.5 z-1 text-2xl sm:top-2.75 sm:left-3">{{ number === null ? '' : dexNo(number) }}</span>
      <div class="relative shrink-0">
        <GameSprite :set="spriteSet" :slug="pokemon.slug" />
        <GameSprite
          v-if="hasShinyLayer"
          :set="spriteSet"
          :slug="pokemon.slug"
          shiny
          class="absolute inset-0 opacity-0 transition-opacity duration-(--dur-2) group-hover:opacity-100"
        />
      </div>
      <Icon
        v-if="hasShinyLayer"
        name="sparkle"
        class="pointer-events-none absolute right-2.5 bottom-2 opacity-0 transition-opacity duration-(--dur-2) group-hover:opacity-100"
      />
    </div>

    <div class="@container px-2.75 pt-2.75 pb-3.25 sm:px-3.25 sm:pt-3.25 sm:pb-3.75">
      <p
        class="title-fit h-6 font-display leading-6 whitespace-nowrap [--max:1.6875rem] sm:h-6.5 sm:leading-6.5 sm:[--max:1.8125rem]"
        :style="{ '--em': lineEm(nameOf(pokemon)) }"
      >{{ nameOf(pokemon) }}</p>
      <p v-if="hasSubline" class="mt-1 h-4 truncate text-[0.8125rem]/4 text-soft">{{ sublineOf(pokemon) }}</p>
      <!-- In a list without that line the few forms have it beside the number, or all cards would keep an empty line for them. -->
      <p
        v-else-if="sublineOf(pokemon)"
        class="absolute top-2 right-2.5 line-clamp-2 max-w-[calc(100%-4.5rem)] text-right text-[0.8125rem]/[1.15] font-semibold text-balance sm:top-2.75 sm:right-3"
      >{{ sublineOf(pokemon) }}</p>
      <!-- One line, whatever the font size: the letters shrink with the card. On the narrowest one two types need all of it. -->
      <div class="mt-2 flex h-4 justify-between gap-1.5 text-[min(0.8125rem,9.4cqi)] leading-4 whitespace-nowrap @max-[8rem]:text-[min(0.8125rem,11.6cqi)] sm:mt-2.25 sm:h-4.25 sm:text-[min(0.875rem,9.4cqi)] sm:leading-4.25">
        <span class="font-semibold">{{ pokemon.types.map((type) => t(`types.${type}`)).join(', ') }}</span>
        <span class="num font-normal! text-soft normal-nums! @max-[8rem]:hidden"><span class="sr-only">{{ t('stats.bst') }} </span>{{ pokemon.bst }}</span>
      </div>
    </div>
  </RouterLink>
</template>
