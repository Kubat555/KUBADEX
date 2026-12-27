<script setup>
// A Pokémon of a place on the map: its sprite on the colour of its type, the name, the levels and the chance to meet it.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { nameOf } from '../lib/names'
import { lineEm } from '../lib/titleSize'
import GameSprite from './ui/GameSprite.vue'

const props = defineProps({
  to: { type: String, required: true },
  row: { type: Object, required: true }, // of eraRows()
  spriteSet: { type: String, required: true },
  mon: { type: Object, required: true }, // `{ min, max, chance, area, varies }` of atPlace()
  /** `row`: the picture on the left. `big`: above the text. `feature`: alone in a wide row */
  look: { type: String, default: 'row', validator: (look) => ['row', 'big', 'feature'].includes(look) },
  /** a gift or a Pokémon that stands there once: one gets it, so there is no chance to show */
  noChance: { type: Boolean, default: false },
  /** an in-game trade: no chance either, and its level is that of the Pokémon one gives */
  nameOnly: { type: Boolean, default: false },
  /** a tile next to it says in which area the chance is best: the same lines stay free here, so that the bars are in one line */
  spare: { type: Boolean, default: false },
})

const { t } = useI18n()

const levels = computed(() => {
  const { min, max } = props.mon
  return t('map.level', { lv: min === max ? min : `${min}–${max}` })
})
const bestArea = computed(() => t('map.bestArea', { area: props.mon.area || t('map.mainArea') }))
</script>

<template>
  <RouterLink :to="to" class="lift encounter on-panel h-full min-w-0 overflow-hidden rounded-lg" :class="look">
    <span class="picture" :style="{ background: `var(--color-type-${row.types[0]})` }">
      <GameSprite :set="spriteSet" :slug="row.slug" :box="look === 'row' ? 128 : 192" />
    </span>

    <span class="facts" :class="{ 'no-chance': noChance || nameOnly }">
      <span class="head">
        <span class="name @container">
          <span class="title-fit block font-display leading-[0.88] whitespace-nowrap" :style="{ '--em': lineEm(nameOf(row)) }">{{ nameOf(row) }}</span>
        </span>
        <span v-if="!nameOnly" class="levels text-soft">{{ levels }}</span>
      </span>
      <template v-if="!noChance && !nameOnly">
        <span class="odds">
          <span class="chance">
            <span v-if="mon.varies || spare" class="note text-soft" :class="{ invisible: !mon.varies }">{{ t('map.atMost') }}</span>
            <span class="percent font-display">{{ t('map.chance', { n: mon.chance }) }}</span>
          </span>
          <span aria-hidden="true" class="track bg-line">
            <span class="block h-full min-w-1 rounded-full bg-white" :style="{ width: `${mon.chance}%` }" />
          </span>
        </span>
        <span v-if="mon.varies || spare" class="best note text-soft" :class="{ invisible: !mon.varies }">{{ bestArea }}</span>
      </template>
    </span>
  </RouterLink>
</template>

<style scoped>
.encounter { display: flex; }
.picture { display: flex; flex: none; align-items: center; justify-content: center; overflow: hidden; }
.facts { display: flex; min-width: 0; flex: 1; flex-direction: column; justify-content: center; container-type: inline-size; }

.name { min-width: 0; flex: 1; }
/* The sizes end with the width of the tile: a large font in the browser must not push anything out of it. */
.levels { font-size: min(var(--text), 10cqi); line-height: 1; white-space: nowrap; }
.chance { display: flex; flex-direction: column; gap: 0.25rem; }
.percent { font-size: min(var(--percent), var(--percent-room)); line-height: 0.8; }
.track { display: block; overflow: hidden; border-radius: 99px; }
.note { font-size: min(0.8125rem, 9cqi); line-height: 1.1; }

/* The picture on the left: name and levels under each other, the chance beside them, the bar under all. */
.row { --max: 1.75rem; --text: 0.875rem; --percent: 2.625rem; --percent-room: 22cqi; min-height: 96px; }
.row .picture { width: 128px; }
.row .facts { padding: 0.625rem 0.75rem; }
.row .facts:not(.no-chance) {
  display: grid;
  grid-template: 'name chance' auto 'levels chance' auto 'track track' auto / minmax(0, 1fr) auto;
  align-content: center;
  gap: 0.5rem;
}
.row .facts:not(.no-chance) > :is(.head, .odds) { display: contents; }
.row .name { grid-area: name; }
.row .levels { grid-area: levels; }
.row .chance { grid-area: chance; justify-content: center; text-align: right; }
.row .track { height: 8px; grid-area: track; margin-top: 2px; }
.row .best { grid-column: 1 / -1; }

/* Name and levels in one line, chance and bar in the next. */
.big { --max: 2.25rem; --text: 0.9375rem; --percent: 3.75rem; --percent-room: 35cqi; flex-direction: column; }
.big .picture { height: 200px; }
.big .facts { justify-content: flex-start; gap: 1.125rem; padding: 1.125rem 1.125rem 1.25rem; }
.big .track { height: 10px; }
.feature { --max: 5.25rem; --text: 1.25rem; --percent: 6.5rem; --percent-room: 35cqi; min-height: 224px; }
.feature .picture { width: 38%; }
.feature .facts { gap: 1.75rem; padding: 1.5rem 2.5rem; }
.feature .track { height: 14px; }
.feature .note { font-size: 1rem; }
:is(.big, .feature) .head { display: flex; align-items: flex-end; gap: 0.625rem; }
:is(.big, .feature) .odds { display: flex; align-items: flex-end; gap: 0.875rem; }
:is(.big, .feature) .chance { min-width: min(5.6875rem, 50cqi); }
:is(.big, .feature) .track { min-width: 0; flex: 1; margin-bottom: calc(min(var(--percent), var(--percent-room)) * 0.4 - 5px); }

/* Without a chance the levels stand under the name in every look. */
.facts.no-chance .head { display: flex; flex-direction: column; align-items: stretch; gap: 0.5rem; }
.facts.no-chance .name { flex: none; }
.feature .no-chance .head { gap: 1rem; }

@media (width >= 40rem) {
  .row { --max: 2rem; --text: 0.9375rem; --percent: 3.375rem; min-height: 108px; }
  .row .facts { padding-inline: 1.125rem; }
}
</style>
