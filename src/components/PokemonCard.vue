<script>
import { spriteSlot } from '../lib/spriteSets'

/**
 * Height of a card in px, whole: the grid needs it before the card is drawn. The texts and the space around them grow with
 * `rem`, the font size of the page (16, or what the user has set in the browser): 4.625 rem, and 1 more for the line of the
 * form. The sprite does not, nor do 13 px: the borders and the letters of the badges. A change of the markup below changes
 * these numbers.
 */
export const cardHeight = (spriteSet, hasSubline, rem) => (
  Math.ceil(13 + (hasSubline ? 5.625 : 4.625) * rem) + spriteSlot(spriteSet).height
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
import { dexNo } from '../lib/utils'
import TypeBadge from './TypeBadge.vue'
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
// Pictures of 3D models have no shiny layer: one screen of them weighs 260–320 KB.
const hasShinyLayer = computed(() => {
  const { isPixelArt, hasShiny } = spriteSlot(spriteSet.value)
  return canHover && isPixelArt && hasShiny
})

// the first type's colour tints the border on hover
const cardStyle = computed(() => ({
  '--t': `color-mix(in srgb, var(--color-type-${props.pokemon.types[0]}) 55%, var(--color-line))`,
}))
</script>

<template>
  <RouterLink
    :to="pokemonPath(game, pokemon)"
    class="group relative block overflow-hidden rounded-xl border border-line bg-surface-1 p-3 transition-[translate,border-color,box-shadow] duration-(--dur-2) ease-out hover:-translate-y-1 hover:border-(--t) hover:shadow-lg hover:shadow-black/40"
    :style="cardStyle"
  >
    <!-- One line, whatever the font size: on a phone these numbers grow with it only as far as both fit. -->
    <div class="flex items-start justify-between gap-1 text-[min(0.75rem,4vw)]/4 whitespace-nowrap text-dim">
      <span class="num">{{ number === null ? '' : dexNo(number) }}</span>
      <span class="num">{{ t('stats.bst') }} {{ pokemon.bst }}</span>
    </div>

    <!-- The slot of a sprite can be a few px wider than the content of a card on a phone: it is centred and may stick out.
         The shiny sprite has the same outline as the normal one, lies on it and loads with it: hovering shows it at once. -->
    <div class="my-0.5 flex justify-center">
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
    </div>
    <Icon
      v-if="hasShinyLayer"
      name="sparkle"
      class="pointer-events-none absolute top-9 right-3 text-accent opacity-0 transition-opacity duration-(--dur-2) group-hover:opacity-90"
    />

    <p class="-mx-2 truncate text-center font-display text-base leading-tight text-ink">{{ nameOf(pokemon) }}</p>
    <p v-if="hasSubline" class="-mx-2 h-4 truncate text-center text-xs text-muted">{{ sublineOf(pokemon) }}</p>
    <!-- low badges with letters of 11px, as cardHeight() counts them; narrower on a 320px phone -->
    <div class="mt-1.5 flex justify-center gap-1 *:px-1.5 *:py-0.5 *:text-[11px] max-[359px]:*:px-1">
      <TypeBadge v-for="type in pokemon.types" :key="type" :type="type" size="sm" />
    </div>
  </RouterLink>
</template>
