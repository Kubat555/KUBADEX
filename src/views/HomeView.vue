<script setup>
// The home page: pick a game, and the whole site becomes its Pokédex.
import { useI18n } from 'vue-i18n'
import { CARTRIDGES } from '../lib/cartridges'
import { usePrefsStore } from '../stores/prefs'
import PageHeader from '../components/ui/PageHeader.vue'

const { t } = useI18n()
const prefs = usePrefsStore()
</script>

<template>
  <div>
    <PageHeader :title="t('home.title')" :accent="t('home.accent')">{{ t('home.lead') }}</PageHeader>

    <ul class="flex flex-wrap gap-2">
      <li v-for="{ slug, name } in CARTRIDGES" :key="slug">
        <RouterLink
          :to="`/${slug}/pokedex`"
          class="inline-flex h-10 items-center rounded-lg border border-line-strong bg-surface-1 px-3 font-display text-base text-ink transition-colors duration-(--dur-1) hover:border-dexglow active:translate-y-px"
          @click="prefs.choose(slug)"
        >{{ name }}</RouterLink>
      </li>
    </ul>
  </div>
</template>
