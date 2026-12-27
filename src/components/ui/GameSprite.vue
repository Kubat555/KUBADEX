<script setup>
// The picture of a Pokémon in a game: a frame of an atlas of the game's sprite set, or the HOME picture, at the bottom
// centre of a slot whose size depends only on the set, or of a square of `box` px, as large as it fits there. Decoration: the
// name must be written next to it. Without a frame, or when a file does not load, the slot stays empty and keeps its size.
import { computed, ref, shallowRef, watch } from 'vue'
import { loadFrames } from '../../lib/api'
import { MAX_RENDER_SCALE, spriteFit, spriteSlot } from '../../lib/spriteSets'

const props = defineProps({
  set: { type: String, required: true }, // `spriteSet` of the cartridge
  slug: { type: String, required: true },
  shiny: { type: Boolean, default: false },
  box: { type: Number, default: null },
})

const MEDIA = `${import.meta.env.BASE_URL}media/v2/`

const slot = computed(() => {
  const own = spriteSlot(props.set)
  if (props.box === null) return own
  const { scale, width, height } = spriteFit(props.set, props.box)
  const scaleOf = own.isPixelArt ? () => scale : (w, h) => Math.min(MAX_RENDER_SCALE, width / w, height / h)
  return { ...own, width, height, scaleOf }
})
// the place it takes on the page
const place = computed(() => ({ width: `${props.box ?? slot.value.width}px`, height: `${props.box ?? slot.value.height}px` }))

// The normal HOME pictures are single files, twice as sharp as the frames of the shiny ones.
const homeFile = computed(() => (props.set === 'home' && !props.shiny ? `${MEDIA}home/${props.slug}.avif` : null))
const failedFile = ref(null)

const atlas = shallowRef(null)
watch(
  [() => props.set, () => props.shiny],
  async ([set, shiny], _, onCleanup) => {
    let isCurrent = true
    onCleanup(() => { isCurrent = false })
    atlas.value = null
    if (homeFile.value || (shiny && !slot.value.hasShiny)) return
    const loaded = await loadFrames(set, shiny).catch(() => null)
    if (isCurrent) atlas.value = loaded
  },
  { immediate: true },
)

const frameStyle = computed(() => {
  const frame = atlas.value?.frames[props.slug]
  if (!frame) return null
  const [file, x, y, w, h] = frame
  const [name, sheetWidth, sheetHeight] = atlas.value.files[file]
  const scale = slot.value.scaleOf(w, h)
  const px = (length) => `${length * scale}px`
  return {
    width: px(w),
    height: px(h),
    backgroundImage: `url(${MEDIA}${name})`,
    backgroundPosition: `${px(-x)} ${px(-y)}`,
    backgroundSize: `${px(sheetWidth)} ${px(sheetHeight)}`,
  }
})
</script>

<template>
  <span
    aria-hidden="true"
    class="flex shrink-0 items-end justify-center"
    :style="place"
  >
    <img
      v-if="homeFile && homeFile !== failedFile"
      :src="homeFile"
      alt=""
      :width="slot.width"
      :height="slot.height"
      class="max-w-none"
      loading="lazy"
      decoding="async"
      @error="failedFile = homeFile"
    />
    <span v-else-if="frameStyle" class="shrink-0 bg-no-repeat" :class="{ pixelated: slot.isPixelArt }" :style="frameStyle" />
  </span>
</template>
