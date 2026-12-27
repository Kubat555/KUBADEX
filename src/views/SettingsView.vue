<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePrefsStore } from '../stores/prefs'
import PageHeader from '../components/ui/PageHeader.vue'
import Segmented from '../components/ui/Segmented.vue'

const { t } = useI18n()
const prefs = usePrefsStore()

const motionOptions = computed(() => [
  { value: 'system', label: t('settings.motionSystem') },
  { value: 'reduce', label: t('settings.motionReduce') },
  { value: 'full', label: t('settings.motionFull') },
])
</script>

<template>
  <div class="wrap max-w-2xl py-6">
    <PageHeader :title="t('nav.settings')">{{ t('settings.saved') }}</PageHeader>

    <div class="divide-y divide-line rounded-2xl border border-line bg-surface-1">
      <section class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:p-5">
        <div class="min-w-0 max-w-sm">
          <h2 class="eyebrow">{{ t('settings.motion') }}</h2>
          <p class="mt-1 text-sm text-muted text-pretty">{{ t('settings.motionHint') }}</p>
        </div>
        <!-- phone: on the narrowest screens (RU at 320) the control scrolls sideways inside the card instead of pushing
             the page sideways. The box reaches the card's borders; its padding keeps the focus outline inside it. The end
             padding is only 8px, so the control may use half of the card's padding before it scrolls (no scroll at 360);
             on a phone the control always has a line of its own, so that moves nothing -->
        <div class="scrollbar-thin flex max-sm:-mx-4 max-sm:-my-1 max-sm:overflow-x-auto max-sm:py-1 max-sm:pr-2 max-sm:pl-4">
          <Segmented v-model="prefs.motion" :options="motionOptions" :label="t('settings.motion')" />
        </div>
      </section>
    </div>
  </div>
</template>
