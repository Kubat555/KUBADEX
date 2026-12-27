<script setup>
// The dialog that changes the game: the same shelf as on the home page, opened at the current cartridge. A cartridge leads to
// the same screen in its game: the Pokédex, this Pokémon, or the tool if that game has it.
// Phone: full screen. Wider: a panel; a click outside it closes. The parent owns `open`.
import { nextTick, ref, useId, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { sameRouteIn } from '../lib/paths'
import { usePrefsStore } from '../stores/prefs'
import CartridgeShelf from './CartridgeShelf.vue'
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
const dialog = ref(null)

watch(() => props.open, async (open) => {
  if (!open) {
    dialog.value.close() // the browser gives the focus back to the button that opened it
    return
  }
  dialog.value.showModal()
  await nextTick()
  const start = dialog.value.querySelector('a[aria-current]') ?? dialog.value.querySelector('a')
  start.focus({ preventScroll: true })
  start.scrollIntoView({ block: 'center' })
})

// The cartridge is a link and opens the page itself. That of the current game leads to this very page, so the dialog cannot
// wait for the page to change.
function pick(game) {
  prefs.choose(game)
  emit('close')
}

// leaving the page another way (Back, the search over this dialog) closes it too
watch(() => route.path, () => props.open && emit('close'))
</script>

<template>
  <!-- `close` also comes when the browser closes the dialog by itself (e.g. a repeated Esc) -->
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    class="game-switcher fixed inset-0 m-0 size-full max-h-none max-w-none bg-transparent p-0 text-ink backdrop:bg-bg/80 sm:px-4 sm:pt-[8vh]"
    @cancel.prevent="emit('close')"
    @close="open && emit('close')"
    @click.self="emit('close')"
  >
    <div
      class="flex h-full flex-col overflow-hidden bg-surface-1 sm:mx-auto sm:h-auto sm:max-h-[84vh] sm:max-w-295 sm:rounded-2xl sm:border sm:border-line-strong sm:shadow-[0_24px_60px_rgb(0_0_0/0.55)]"
    >
      <header class="flex h-14 shrink-0 items-center justify-between border-b border-line pr-1.5 pl-4 sm:pl-5">
        <h2 :id="titleId" class="font-display text-base tracking-[1px] uppercase">{{ t(current ? 'switcher.title' : 'switcher.choose') }}</h2>
        <button
          type="button"
          :aria-label="t('common.close')"
          class="grid size-11 shrink-0 place-items-center rounded-lg text-muted transition-colors duration-(--dur-1) hover:text-ink active:translate-y-px"
          @click="emit('close')"
        >
          <Icon name="close" />
        </button>
      </header>
      <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
        <CartridgeShelf v-if="open" :current="current" :to="(game) => sameRouteIn(route, game)" @pick="pick" />
      </div>
    </div>
  </dialog>
</template>

<style>
/* the page behind the open dialog does not scroll */
:root:has(.game-switcher[open]) { overflow: hidden; }
</style>
