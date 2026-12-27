<script setup>
// A trainer without the empty edges of the frame. `scale` in whole pixels. Decoration: the name must be written next to it.
import { computed } from 'vue'
import { spriteUrl } from '../lib/api'
import { TRAINER_BOXES } from '../data/trainerBoxes'

const props = defineProps({
  name: { type: String, required: true }, // `sprite` of bosses.json
  scale: { type: Number, default: 3 },
})

const FRAME = 80

const styles = computed(() => {
  const [left, right, top, bottom] = TRAINER_BOXES[props.name]
  const px = (n) => `${n * props.scale}px`
  return {
    box: { width: px(right - left + 1), height: px(bottom - top + 1) },
    frame: { width: px(FRAME), height: px(FRAME), margin: `${px(-top)} 0 0 ${px(-left)}` },
  }
})
</script>

<template>
  <span aria-hidden="true" class="block shrink-0 overflow-hidden" :style="styles.box">
    <img
      :src="spriteUrl(name, 'trainers')"
      alt=""
      :width="FRAME * scale"
      :height="FRAME * scale"
      loading="lazy"
      decoding="async"
      class="pixelated max-w-none"
      :style="styles.frame"
    />
  </span>
</template>
