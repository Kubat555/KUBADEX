<script setup>
// Pokémon picker (Compare, Team): an ARIA 1.2 combobox, the same pattern as the search palette.
// Focus stays in the field; ↑/↓ move the active option (aria-activedescendant), Enter picks it, Esc closes the list.
// An empty field lists the first entries of the dex; typed text is ranked by the shared search (names, numbers, typos).
// The list hangs from the lower edge of the nearest positioned parent; `inline` puts it under the field, where it moves
// what follows and therefore stays open when the field loses the focus.
import { ref, shallowRef, computed, watch, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { loadRows } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { nameOf } from '../lib/names'
import { searchPokemon } from '../lib/search'
import { speciesCards } from '../lib/speciesCards'
import { lineEm } from '../lib/titleSize'
import { dexNo } from '../lib/utils'
import GameSprite from './ui/GameSprite.vue'
import Icon from './ui/Icon.vue'
import SearchField from './ui/SearchField.vue'

const props = defineProps({
  game: { type: String, required: true },
  exclude: { type: Array, default: () => [] }, // National numbers
  placeholder: { type: String, required: true },
  label: { type: String, required: true }, // accessible name of the field
  inline: { type: Boolean, default: false },
})
const emit = defineEmits(['pick']) // the National number

const { t } = useI18n()
const listId = useId()
const optionId = (i) => `${listId}-${i}`

const LIMIT = 8
const rows = shallowRef(null)
const cards = computed(() => (rows.value ? speciesCards(rows.value, props.game) : []))
const query = ref('')
const open = ref(false)
const active = ref(0)
const wrapEl = ref(null)
const field = ref(null)
const alignRight = ref(false)
let opensOnFocus = true
/** `list: false` when the page moves the focus here by itself: then the list comes with the first letter or arrow key. */
function focus({ list = true } = {}) {
  opensOnFocus = list
  field.value?.focus()
  opensOnFocus = true
}
defineExpose({ focus })

// the page says when the data do not come; here the next focus asks again
const load = () => loadRows().then((loaded) => { rows.value = loaded }, () => {})
load()

const BY_SPECIES = { numberOf: (row) => row.species, orderOf: (row) => row.species }
const results = computed(() => {
  const allowed = (list) => list.filter((row) => !props.exclude.includes(row.species))
  if (!query.value.trim()) return allowed(cards.value).slice(0, LIMIT)
  // enough matches that LIMIT are left once the excluded ones are dropped
  return allowed(searchPokemon(cards.value, query.value, { ...BY_SPECIES, limit: LIMIT + props.exclude.length })).slice(0, LIMIT)
})
const expanded = computed(() => open.value && results.value.length > 0)
watch(results, () => (active.value = 0))

const LIST_WIDTH = 304 // w-76: wider than a slot of the team, so that names have room
function show() {
  const left = wrapEl.value?.offsetParent?.getBoundingClientRect().left ?? 0
  alignRight.value = left + LIST_WIDTH > window.innerWidth - 16
  open.value = true
}
function onFocus() {
  if (!rows.value) load()
  active.value = 0
  if (opensOnFocus) show()
}

function pick(row) {
  if (!row) return
  emit('pick', row.species)
  query.value = ''
  open.value = false
}

function onKeydown(e) {
  if (e.isComposing) return
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault() // keep the caret in place
    const n = results.value.length
    if (!n) return
    if (!expanded.value) {
      show()
      active.value = 0
    } else active.value = (active.value + (e.key === 'ArrowDown' ? 1 : -1) + n) % n
  } else if (e.key === 'Enter' && expanded.value) {
    e.preventDefault()
    pick(results.value[active.value])
  } else if (e.key === 'Escape' && open.value) {
    e.preventDefault()
    open.value = false
  }
}

// options keep the focus in the field (mousedown is prevented); the delay is a safety net for a blur before the click
const onBlur = () => { if (!props.inline) setTimeout(() => (open.value = false), 150) }

const facts = ({ species, types }) => [dexNo(species), ...types.map((type) => t(`types.${type}`))].join(', ')
</script>

<template>
  <div ref="wrapEl">
    <SearchField
      ref="field"
      v-model="query"
      type="text"
      role="combobox"
      :label="label"
      :placeholder="placeholder"
      :aria-expanded="expanded"
      :aria-controls="listId"
      aria-autocomplete="list"
      :aria-activedescendant="expanded ? optionId(active) : undefined"
      autocomplete="off"
      autocapitalize="off"
      autocorrect="off"
      spellcheck="false"
      @focus="onFocus"
      @click="show"
      @input="show"
      @keydown="onKeydown"
      @blur="onBlur"
    />
    <ul
      v-show="expanded"
      :id="listId"
      role="listbox"
      :aria-label="t('search.results')"
      class="flex flex-col"
      :class="inline
        ? 'mt-4 gap-1'
        : ['drop', alignRight ? 'right-0' : 'left-0']"
    >
      <!-- the pictures only while the list is open: a team has up to six of these -->
      <template v-if="expanded">
        <li
          v-for="(row, i) in results"
          :id="optionId(i)"
          :key="row.species"
          role="option"
          :aria-selected="i === active"
          class="flex min-w-0 cursor-pointer items-center rounded-lg pr-3.5"
          :class="[inline ? 'gap-3.5 p-1' : 'gap-3 p-0.5', i === active ? 'bg-accent text-on-light' : 'text-white']"
          @mousedown.prevent
          @mousemove="active = i"
          @click="pick(row)"
        >
          <span
            class="grid shrink-0 place-items-center overflow-hidden rounded-[7px]"
            :class="inline ? 'size-[68px]' : 'size-[62px]'"
            :style="{ background: `var(--color-type-${row.types[0]})` }"
          >
            <GameSprite :set="cartridge(game).spriteSet" :slug="row.slug" :box="64" />
          </span>
          <span class="@container flex min-w-0 flex-1 flex-col gap-1.5">
            <span
              class="title-fit font-display leading-[0.88] whitespace-nowrap"
              :class="inline ? '[--max:2rem]' : '[--max:1.875rem]'"
              :style="{ '--em': lineEm(nameOf(row)) }"
            >{{ nameOf(row) }}</span>
            <span class="truncate text-sm leading-tight font-medium" :class="{ 'text-[0.9375rem]': inline }">{{ facts(row) }}</span>
          </span>
          <Icon v-if="i === active" name="plus" :size="26" />
        </li>
      </template>
    </ul>
  </div>
</template>

<style scoped>
/* the list hangs over the page */
.drop {
  position: absolute; top: 100%; z-index: 10; width: 19rem; min-width: 100%; max-width: calc(100vw - 2rem); margin-top: 0.25rem;
  gap: 0.125rem; padding: 0.375rem; border-radius: 10px; background: var(--line); box-shadow: 0 25px 50px -12px rgb(0 0 0 / 0.6);
}
</style>
