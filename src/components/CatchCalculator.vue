<script setup>
import { ref, computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { catchChance, BALLS, STATUSES } from '../lib/catchRate'
import { spriteUrl } from '../lib/api'
import { lineEm } from '../lib/titleSize'
import Chip from './ui/Chip.vue'
import Segmented from './ui/Segmented.vue'
import SpriteImg from './ui/SpriteImg.vue'

const props = defineProps({
  catchRate: { type: Number, required: true },
  types: { type: Array, required: true },
})

const { t, locale } = useI18n()
const hpId = useId()

const hp = ref(100) // percent of max HP
const oneHp = ref(false)
const status = ref('none')

const hpFrac = computed(() => (oneHp.value ? 0.02 : Math.max(1, hp.value) / 100))
const statusMult = computed(() => STATUSES.find((s) => s.id === status.value).mult)
const statusOptions = computed(() => STATUSES.map((s) => ({ value: s.id, label: t(`catch.status.${s.id}`) })))

const rows = computed(() => {
  const chances = BALLS.map((b) => catchChance(props.catchRate, hpFrac.value, b.mult(props.types), statusMult.value))
  const best = Math.max(...chances)
  const isEqual = chances.every((p) => p === best) // then no ball stands out
  return BALLS.map((b, i) => ({ ...b, p: chances[i], isBest: !isEqual && chances[i] === best }))
})

const percent = computed(() => ({
  whole: new Intl.NumberFormat(locale.value, { style: 'percent', maximumFractionDigits: 0 }),
  tenth: new Intl.NumberFormat(locale.value, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }),
}))
const pct = (p) => (p >= 0.999 ? percent.value.whole.format(1) : p < 0.001 ? `<${percent.value.tenth.format(0.001)}` : percent.value.tenth.format(p))
const hpText = computed(() => percent.value.whole.format(hp.value / 100))
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-7 gap-y-3.5">
    <!-- the line takes all the room that is left in its row; if the switches stand under it, they fill theirs -->
    <div class="flex min-w-0 flex-[999_1_20rem] items-center gap-3.5">
      <label :for="hpId" class="text-[1.0625rem] font-semibold">{{ t('catch.hp') }}</label>
      <input
        :id="hpId"
        v-model.number="hp"
        type="range" min="1" max="100"
        class="slider min-w-0 flex-1"
        :style="{ '--share': `${hp}%` }"
        :aria-valuetext="hpText"
        :disabled="oneHp"
      />
      <span class="w-19 shrink-0 text-right font-display text-[2.125rem]">{{ oneHp ? t('catch.oneHp') : hpText }}</span>
    </div>
    <div class="flex grow flex-wrap items-center gap-2.5 sm:gap-3.5">
      <!-- as wide as with its check mark, so that nothing beside it moves -->
      <Chip :pressed="oneHp" class="min-w-39 grow justify-center" @click="oneHp = !oneHp">{{ t('catch.falseSwipe') }}</Chip>
      <Segmented
        v-model="status" :options="statusOptions" :label="t('catch.statusLabel')"
        class="grow *:grow max-sm:*:px-2.5 max-sm:*:text-[0.9375rem] max-[23rem]:*:px-1.5 max-[23rem]:*:text-sm"
      />
    </div>
  </div>

  <!-- seven in a row, four and three, or two by two: the last row is filled in any case -->
  <ul class="balls">
    <li v-for="b in rows" :key="b.id" class="flex flex-col items-center gap-1.5 rounded-[10px] on-panel px-3 pt-4 pb-4.5 text-center">
      <SpriteImg :src="spriteUrl(b.sprite, 'balls')" alt="" :w="30" :scale="2" />
      <p class="text-base leading-snug font-bold">{{ b.label }}</p>
      <p class="@container w-full">
        <span
          class="title-fit block font-display leading-[0.95] whitespace-nowrap [--max:3.25rem]"
          :class="b.isBest ? 'text-accent' : ''"
          :style="{ '--em': lineEm(pct(b.p)) }"
        >{{ pct(b.p) }}</span>
      </p>
      <p class="text-sm leading-[1.35] text-soft">
        {{ b.p > 0 ? t('catch.inFive', { chance: pct(1 - Math.pow(1 - b.p, 5)) }) : t('catch.never') }}
      </p>
      <p class="text-sm leading-[1.35] text-balance text-soft">{{ b.note ? t(`catch.notes.${b.id}`) : t('catch.always') }}</p>
    </li>
  </ul>
  <p class="text-sm text-soft">{{ t('catch.footnote', { rate: catchRate }) }}</p>
</template>

<style scoped>
.balls { display: flex; flex-wrap: wrap; gap: 10px; }
.balls > li { min-width: 0; flex: 1 0 calc((100% - 10px) / 2); }
@media (width >= 40rem) {
  .balls > li { flex-basis: calc((100% - 30px) / 4); }
}
@media (width >= 64rem) {
  .balls { gap: 14px; flex-wrap: nowrap; }
  .balls > li { flex: 1 1 0; }
}

/* A finger gets 44px, the line has the 8px of the other bars; the part on the left of the thumb is filled. */
.slider {
  --filled: linear-gradient(to right, var(--color-accent) var(--share), var(--line) var(--share));
  height: 2.75rem;
  cursor: pointer;
  appearance: none;
  background: transparent;
  border-radius: 6px;
}
.slider::-webkit-slider-runnable-track { height: 8px; border-radius: 3px; background: var(--filled); }
.slider::-moz-range-track { height: 8px; border-radius: 3px; background: var(--filled); }
.slider::-webkit-slider-thumb {
  width: 24px;
  height: 24px;
  margin-top: -8px;
  appearance: none;
  border-radius: 50%;
  background: var(--color-accent);
}
.slider::-moz-range-thumb { width: 24px; height: 24px; border: 0; border-radius: 50%; background: var(--color-accent); }
.slider:disabled { cursor: not-allowed; opacity: 0.4; }
</style>
