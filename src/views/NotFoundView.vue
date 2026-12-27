<script setup>
// 404: an unknown address (catch-all route) or an unknown Pokémon (PokemonView renders it in place).
import { useI18n } from 'vue-i18n'
import { usePrefsStore } from '../stores/prefs'
import EmptyState from '../components/ui/EmptyState.vue'

const { t } = useI18n()
const prefs = usePrefsStore()
</script>

<template>
  <div class="mx-auto max-w-2xl py-6">
    <EmptyState :title="t('errors.notFound')" :hint="t('errors.notFoundHint')">
      <template #actions>
        <RouterLink
          :to="`/${prefs.current}/pokedex`"
          class="inline-flex h-10 items-center rounded-lg border border-line-strong bg-surface-2 px-4 font-display text-base uppercase tracking-[1px] text-ink transition-colors duration-(--dur-1) hover:border-dexglow active:translate-y-px"
        >{{ t('errors.toPokedex') }}</RouterLink>
      </template>
    </EmptyState>
  </div>
</template>
