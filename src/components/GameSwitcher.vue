<script setup>
// The window that changes the game: the same wall as on the home page, opened at the current game. A cover leads to the same
// screen in its game: the Pokédex, this Pokémon, or the tool if that game has it.
// Phone: full screen. Wider: a panel; a click outside it closes. The parent owns `open`.
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { sameRouteIn } from '../lib/paths'
import { lineEm } from '../lib/titleSize'
import { usePrefsStore } from '../stores/prefs'
import GameWall from './GameWall.vue'
import Icon from './ui/Icon.vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  current: { type: String, default: null }, // slug of the marked game, null = none is chosen yet
})
const emit = defineEmits(['close'])

const { t } = useI18n()
const route = useRoute()
const prefs = usePrefsStore()
const titleId = useId()
const title = computed(() => t(props.current ? 'switcher.title' : 'switcher.choose'))
const dialog = ref(null)
const box = ref(null) // the part that scrolls
const end = ref(null) // under the last game
const hasMore = ref(false) // the end is below the edge

watch(() => props.open, (open) => {
  if (open) show()
  else dialog.value.close() // the browser gives the focus back to the button that opened it
})
onMounted(() => props.open && show()) // a header that loads this window only for the first click mounts it open

async function show() {
  dialog.value.showModal()
  await nextTick()
  const start = dialog.value.querySelector('a[aria-current]') ?? dialog.value.querySelector('a')
  start.focus({ preventScroll: true })
  start.scrollIntoView({ block: 'center' })
}

watch(end, (el, _, onCleanup) => {
  hasMore.value = false
  if (!el) return
  const observer = new IntersectionObserver((entries) => { hasMore.value = !entries.at(-1).isIntersecting }, { root: box.value })
  observer.observe(el)
  onCleanup(() => observer.disconnect())
})

// The cover is a link and opens the page itself. That of the current game leads to this very page, so the window cannot wait
// for the page to change.
function pick(game) {
  prefs.choose(game)
  emit('close')
}

// leaving the page another way (Back, the search over this window) closes it too
watch(() => route.path, () => props.open && emit('close'))
</script>

<template>
  <!-- `close` also comes when the browser closes the dialog by itself (e.g. a repeated Esc) -->
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    class="game-switcher fixed inset-0 m-0 size-full max-h-none max-w-none place-items-center bg-transparent p-0 text-white backdrop:bg-ground/80 open:grid"
    @cancel.prevent="emit('close')"
    @close="open && emit('close')"
    @click.self="emit('close')"
  >
    <div class="window on-panel relative flex size-full flex-col overflow-hidden sm:h-auto sm:rounded-[10px]">
      <header class="on-stripes flex shrink-0 items-center gap-4 px-4 py-3.5 md:px-6 lg:gap-8 lg:py-5 lg:pr-6 lg:pl-7">
        <div class="@container min-w-0 flex-1">
          <h2
            :id="titleId"
            class="title-fit font-display leading-[0.8] whitespace-nowrap [--max:3.5rem] lg:[--max:5.25rem]"
            :style="{ '--em': lineEm(title) }"
          >{{ title }}</h2>
        </div>
        <p class="w-82.5 shrink-0 text-[1.0625rem] leading-[1.4] font-medium max-lg:hidden">{{ t('shelf.allHint') }}</p>
        <button
          type="button"
          :aria-label="t('common.close')"
          class="close press grid size-12 shrink-0 cursor-pointer place-items-center rounded-lg bg-control lg:size-14"
          @click="emit('close')"
        >
          <Icon name="close" :size="24" />
        </button>
      </header>
      <div ref="box" class="scroll min-h-0 flex-1 scroll-pb-14 overflow-y-auto overscroll-contain px-4 pt-4.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-6 lg:px-7 lg:pt-6.5 lg:pb-4.5">
        <template v-if="open">
          <GameWall
            class="wall"
            :current="current"
            :to="(game) => sameRouteIn(route, game)"
            @pick="pick"
          />
          <p class="mt-4.5 text-[0.9375rem] leading-[1.45] text-pretty text-soft lg:hidden">{{ t('shelf.allHint') }}</p>
          <div ref="end" class="h-px" />
        </template>
      </div>
      <!-- The edge can fall between two rows, where nothing is cut, and a Mac shows no scrollbar: without a sign the wall would
           look complete. -->
      <div
        aria-hidden="true"
        class="more pointer-events-none absolute inset-x-0 bottom-0 flex h-14 items-end justify-center pb-2 transition-opacity duration-(--dur-2)"
        :class="{ 'opacity-0': !hasMore }"
      >
        <Icon name="chevron-down" />
      </div>
    </div>
  </dialog>
</template>

<style>
/* the page behind the open window does not scroll */
:root:has(.game-switcher[open]) { overflow: hidden; }
</style>

<style scoped>
.wall {
  grid-template-columns: repeat(4, minmax(0, 1fr)); column-gap: 0.5rem; row-gap: 0.875rem; font-size: 0.78rem;
  @media (width >= 480px) { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  @media (width >= 40rem) { grid-template-columns: repeat(8, minmax(0, 1fr)); row-gap: 0.75rem; }
  @media (width >= 48rem) { font-size: 0.8125rem; }
  @media (width >= 64rem) { grid-auto-rows: minmax(0, 1fr); grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 0.75rem; }
  @media (width >= 80rem) { font-size: 0.875rem; line-height: calc(1.25 / 0.875); }
}

.more { background: linear-gradient(to top in oklab, var(--panel) 30%, transparent); }

@media (width >= 640px) {
  .game-switcher { padding: 16px; }
  .window { max-height: calc(100dvh - 32px); }
}
@media (width >= 1280px) {
  .game-switcher { padding-inline: 40px; }
}
/* All games without scrolling. The tiles are squares, so with twelve in a row 3px of width make 1px of height; the number is
   what the rest of the window takes (its head, the names, the gaps). */
@media (width >= 1024px) {
  .window { width: min(100%, 1360px, max(960px, 300dvh - 970px)); }
}
@media (width >= 1024px) and (height < 720px) {
  .game-switcher { padding-block: 8px; }
  .window { width: min(100%, 1360px, max(960px, 300dvh - 740px)); max-height: calc(100dvh - 16px); }
  header { padding-block: 12px; }
  h2 { --max: 3.5rem; }
  .close { width: 45px; height: 45px; }
  .scroll { padding-block: 18px 14px; }
  .wall { gap: 10px; font-size: 0.8125rem; }
}
</style>
