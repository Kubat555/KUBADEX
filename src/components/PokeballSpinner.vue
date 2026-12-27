<script setup>
import { useI18n } from 'vue-i18n'

// `label` is shown under the ball; without one it says the localized "Loading…".
defineProps({ label: { type: String, default: null } })

const { t } = useI18n()
</script>

<template>
  <div role="status" class="flex flex-col items-center gap-3 py-20">
    <svg aria-hidden="true" viewBox="0 0 32 32" class="size-10 animate-spin" style="animation-duration: 0.9s">
      <circle cx="16" cy="16" r="15" fill="#fff" />
      <path d="M1 16a15 15 0 0 1 30 0z" fill="#e5391f" />
      <path d="M1 16h30" stroke="#14171f" stroke-width="3" />
      <circle cx="16" cy="16" r="15" fill="none" stroke="#14171f" stroke-width="2" />
      <circle cx="16" cy="16" r="4.5" fill="#fff" stroke="#14171f" stroke-width="2.5" />
    </svg>
    <p class="text-base font-semibold text-soft">{{ label ?? t('common.loading') }}</p>
  </div>
</template>
