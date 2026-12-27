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
  hasSubline: { type: Boolean, default: false }, // the cards of this list have room for a line with the form
})

const { t } = useI18n()

// The title above the line says the species: "Gigantamax Rapid Strike", not "Gigantamax Rapid Strike Urshifu".
const form = computed(() => {
  const label = sublineOf(props.pokemon)
  const name = ` ${nameOf(props.pokemon)}`
  return label?.endsWith(name) ? label.slice(0, -name.length) : label
})
// lineEm() counts the capitals of the titles. The text font is wider: a long name by up to 1.3, half of one in semibold by 1.4.
const lineStyle = computed(() => ({ '--em': lineEm(form.value) * 1.3 }))
const formStyle = computed(() => {
  const words = form.value.split(' ')
  const line = (from, to) => lineEm(words.slice(from, to).join(' '))
  return { '--em': Math.min(...words.map((_, i) => Math.max(line(0, i), line(i)))) * 1.4 } // broken into two lines
})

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
      <span class="num number">{{ number === null ? '' : dexNo(number) }}</span>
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
        class="name title-fit font-display whitespace-nowrap"
        :style="{ '--em': lineEm(nameOf(pokemon)) }"
      >{{ nameOf(pokemon) }}</p>
      <!-- A card without a form has its types right under the name, and the room of the line at its lower edge. In a list
           without that room the few forms are named beside the number, or all cards would be higher for them. -->
      <p v-if="form && hasSubline" class="line text-soft" :style="lineStyle">{{ form }}</p>
      <p v-else-if="form" class="form font-semibold" :style="formStyle">{{ form }}</p>
      <!-- One line, whatever the font size: the letters shrink with the card. On the narrowest one two types need all of it. -->
      <div class="types flex justify-between gap-1.5 whitespace-nowrap">
        <span class="font-semibold">{{ pokemon.types.map((type) => t(`types.${type}`)).join(', ') }}</span>
        <span class="num font-normal! text-soft normal-nums! @max-[8rem]:hidden"><span class="sr-only">{{ t('stats.bst') }} </span>{{ pokemon.bst }}</span>
      </div>
    </div>
  </RouterLink>
</template>

<style scoped>
/* large as a title; `num`, the look of a number in a text, is only its name here */
.number {
  position: absolute; top: 0.5625rem; left: 0.625rem; z-index: 1;
  font: 900 1.5rem / 0.9 var(--font-display); font-synthesis: none; font-variant-numeric: normal; text-transform: uppercase;
  @media (width >= 40rem) { top: 0.6875rem; left: 0.75rem; }
}
.name {
  height: 1.5rem; line-height: 1.5rem; --max: 1.6875rem;
  @media (width >= 40rem) { height: 1.625rem; line-height: 1.625rem; --max: 1.8125rem; }
}
.line { margin-top: 0.25rem; height: 1rem; font-size: min(0.8125rem, 100cqi / var(--em)); line-height: 1rem; white-space: nowrap; }
/* beside the number, which takes 4.5rem of the card; in cqi, of the card without its padding, that is less */
.form {
  position: absolute; top: 0.5rem; right: 0.625rem; max-width: calc(100% - 4.5rem);
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden;
  text-align: right; font-size: min(0.8125rem, (100cqi - 3.125rem) / var(--em)); line-height: 1.15; text-wrap: balance;
  @media (width >= 40rem) { top: 0.6875rem; right: 0.75rem; font-size: min(0.8125rem, (100cqi - 2.875rem) / var(--em)); }
}
.types {
  margin-top: 0.5rem; height: 1rem; font-size: min(0.8125rem, 9.4cqi); line-height: 1rem;
  @media (width >= 40rem) { margin-top: 0.5625rem; height: 1.0625rem; font-size: min(0.875rem, 9.4cqi); line-height: 1.0625rem; }
  @container (width < 8rem) { font-size: min(0.8125rem, 11.6cqi); }
}
</style>
