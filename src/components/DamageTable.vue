<script setup>
// How hard each type of attack hits each of some Pokémon. From 1200px a row for each Pokémon and a column for each type;
// on narrower screens the other way round.
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMedia } from '../composables/useMedia'
import { spriteUrl } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { nameOf } from '../lib/names'
import { lineEm } from '../lib/titleSize'
import { TYPES } from '../lib/typeChart'
import { fmtMult } from '../lib/utils'
import GameSprite from './ui/GameSprite.vue'
import SpriteImg from './ui/SpriteImg.vue'

const props = defineProps({
  game: { type: String, required: true },
  members: { type: Array, required: true }, // [{ row, takes }]: `row` of eraRows(), `takes` of defenseProfile()
  label: { type: String, required: true },
})

const { t } = useI18n()
const set = computed(() => cartridge(props.game).spriteSet)

const isWide = useMedia('(min-width: 1200px)')
const isPhone = useMedia('(width < 40rem)')
// four and more columns on a phone are too narrow for a sprite of the game and a name
const isTight = computed(() => isPhone.value && props.members.length > 3)

const LOOK = {
  4: 'bg-bad text-on-light',
  2: 'bg-[#5b2a20] text-[#ffb29a]',
  0.5: 'bg-[#15405c] text-good',
  0.25: 'bg-[#2a6d99] text-white',
  0: 'bg-good text-on-light',
}
// `--fits`: the largest size in which "×½" fits into its cell, whatever font size the browser has
const lookOf = (value) => (value === 1
  ? 'bg-panel text-[min(0.8125rem,var(--fits))] font-normal text-soft min-[1200px]:text-sm'
  : `${LOOK[value]} font-display text-[min(1.4375rem,var(--fits))] min-[1200px]:text-[min(1.875rem,3.1cqi)]`)
const tileOf = (type) => ({ background: `var(--color-type-${type})` })
</script>

<template>
  <!-- the gaps are borders in the colour of the page; -2px, so that the outer ones do not indent the table -->
  <div class="@container -mx-0.5">
    <table v-if="isWide" :aria-label="label" class="damage">
      <thead>
        <tr>
          <th scope="col" class="w-[14.6%] text-left text-sm text-soft">{{ t('compare.col.pokemon') }}</th>
          <!-- never wider than its column, whatever font size the browser has -->
          <th v-for="type in TYPES" :key="type" scope="col" class="h-10.5 text-[min(0.875rem,1.06cqi)] tracking-[-0.01em]" :style="tileOf(type)">{{ t(`types.${type}`) }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="{ row, takes } in members" :key="row.species">
          <th scope="row" class="text-left" :class="members.length > 3 ? 'h-18' : 'h-19'" :style="tileOf(row.types[0])">
            <span class="flex items-center gap-1.5 pr-1 pl-0.75">
              <GameSprite :set="set" :slug="row.slug" :box="64" />
              <span class="@container min-w-0 flex-1">
                <span class="title-fit block font-display whitespace-nowrap [--max:1.53rem]" :style="{ '--em': lineEm(nameOf(row)) }">{{ nameOf(row) }}</span>
              </span>
            </span>
          </th>
          <td v-for="type in TYPES" :key="type" :class="lookOf(takes[type])">×{{ fmtMult(takes[type]) }}</td>
        </tr>
      </tbody>
    </table>

    <table v-else :aria-label="label" class="damage" :style="{ '--fits': `${50 / members.length}cqi` }">
      <thead>
        <tr>
          <th scope="col" class="pb-2 text-left align-bottom text-[min(0.8125rem,3.7cqi)] text-soft" :class="isTight ? 'w-[min(4.4rem,20cqi)]' : 'w-[25%] sm:w-[20%]'">{{ t('compare.col.attack') }}</th>
          <th v-for="{ row } in members" :key="row.species" scope="col" :style="tileOf(row.types[0])">
            <!-- The small pictures are up to 51px wide and a column of six is 45px. They stay whole: a wide one reaches over the
                 edge of its plate. -->
            <span v-if="isTight" class="flex h-12 items-center justify-center">
              <SpriteImg :src="spriteUrl(row.species, 'icons')" :alt="nameOf(row)" :w="68" :h="56" centred class="-my-1" />
            </span>
            <span v-else class="flex flex-col items-center gap-0.5 px-1 pt-1 pb-2">
              <GameSprite :set="set" :slug="row.slug" :box="64" />
              <span class="@container w-full">
                <span class="title-fit block font-display leading-[0.8] whitespace-nowrap [--max:1.3125rem]" :style="{ '--em': lineEm(nameOf(row)) }">{{ nameOf(row) }}</span>
              </span>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="type in TYPES" :key="type">
          <th scope="row" class="h-10.5 pl-[min(0.5625rem,2cqi)] text-left text-[min(0.875rem,3.9cqi)]" :style="tileOf(type)">{{ t(`types.${type}`) }}</th>
          <td v-for="{ row, takes } in members" :key="row.species" :class="lookOf(takes[type])">×{{ fmtMult(takes[type]) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
@layer components {
  .damage {
    width: 100%;
    table-layout: fixed;
    border-collapse: separate;
    border-spacing: 0;
  }
  .damage th, .damage td {
    padding: 0;
    border: 2px solid var(--ground);
    border-radius: 7px;
    background-clip: padding-box;
    text-align: center;
    line-height: 1;
  }
  .damage th { font-weight: 600; }
}
</style>
