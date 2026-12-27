<script setup>
// The tabs of the phone menu: five, or three in a game without tools. They stand twice: in the bar at the lower edge and,
// while "More" covers it, under "More" (`more`), where that tab is the chosen one.
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useNavLinks } from '../composables/useNavLinks'
import Icon from './ui/Icon.vue'

const props = defineProps({
  more: { type: Boolean, default: false }, // "More" is open
})
defineEmits(['search', 'more', 'leave']) // `leave`: a link was followed, maybe to this very page

const { t } = useI18n()
const route = useRoute()
const { tools, to, section } = useNavLinks()

const tabs = computed(() => [
  { name: 'pokedex', icon: 'list' },
  { name: 'map', icon: 'map' },
  { name: 'search', icon: 'search' },
  { name: 'bosses', icon: 'swords' },
  { name: 'more', icon: 'more' },
].filter(({ name }) => !['map', 'bosses'].includes(name) || tools.value.includes(name)))

// The entries without a tab of their own are in "More". A page of none, the 404, marks nothing, nor does the home page: it is
// where the visitor starts, not a page that was chosen in "More".
const isInMore = (name) => name !== 'home' && name in to.value && !tabs.value.some((tab) => tab.name === name)
const chosen = computed(() => (props.more || isInMore(section.value) ? 'more' : section.value))

const LOOK = 'flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1 text-[0.78125rem] leading-none font-semibold focus-visible:-outline-offset-3'
</script>

<template>
  <nav :aria-label="t('nav.main')" class="border-t-2 border-field bg-ground pb-[env(safe-area-inset-bottom)]">
    <ul class="grid h-[calc(var(--tabbar)-2px)] auto-cols-fr grid-flow-col">
      <li v-for="{ name, icon } in tabs" :key="name" :class="{ 'text-accent': name === chosen }">
        <button v-if="name === 'search'" type="button" aria-haspopup="dialog" :class="LOOK" @click="$emit('search')">
          <Icon :name="icon" :size="22" />{{ t('common.search') }}
        </button>
        <button
          v-else-if="name === 'more'"
          type="button"
          aria-haspopup="dialog"
          :aria-expanded="more"
          :aria-current="!more && name === chosen ? 'true' : undefined"
          :class="LOOK"
          @click="$emit('more')"
        >
          <Icon :name="icon" :size="22" />{{ t('nav.more') }}
        </button>
        <RouterLink
          v-else
          :to="to[name]"
          :aria-current="section === name ? (route.name === name ? 'page' : 'true') : undefined"
          :class="LOOK"
          @click="$emit('leave')"
        >
          <Icon :name="icon" :size="22" />{{ t(`nav.${name}`) }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
