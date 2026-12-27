<script setup>
// One of N (radio group): the chosen one is a white plate in a dark track. Many options wrap into lines.
// Roving tabindex: Tab reaches the group once, arrows move the choice and the focus (wrapping at the ends).
// `md` is 52px high with buttons of 44 (default), `sm` 40px for tight rows: there a finger still gets 44.
const props = defineProps({
  modelValue: { type: [String, Number, Boolean], default: null },
  options: { type: Array, required: true }, // [{ value, label }]
  label: { type: String, required: true },
  size: { type: String, default: 'md', validator: (v) => v === 'md' || v === 'sm' },
})
const emit = defineEmits(['update:modelValue'])

const STEP = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
const buttons = []

// the option that takes the Tab stop: the selected one, else the first
function tabStop(i) {
  const selected = props.options.findIndex((o) => o.value === props.modelValue)
  return i === (selected === -1 ? 0 : selected)
}

function select(i) {
  const value = props.options[i].value
  if (value !== props.modelValue) emit('update:modelValue', value)
}

function onKeydown(e, i) {
  const step = STEP[e.key]
  // Alt/Cmd+arrow belong to the browser (history, text navigation)
  if (!step || e.altKey || e.ctrlKey || e.metaKey) return
  e.preventDefault()
  const n = props.options.length
  const next = (i + step + n) % n
  select(next)
  buttons[next]?.focus()
}
</script>

<template>
  <div
    role="radiogroup"
    :aria-label="label"
    class="inline-flex flex-wrap gap-0.5 rounded-lg bg-control p-1"
  >
    <button
      v-for="(o, i) in options"
      :key="String(o.value)"
      :ref="(el) => (buttons[i] = el)"
      type="button"
      role="radio"
      :aria-checked="o.value === modelValue"
      :tabindex="tabStop(i) ? 0 : -1"
      class="relative cursor-pointer rounded-md font-bold whitespace-nowrap focus-visible:z-1"
      :class="[
        size === 'sm' ? 'min-h-8 px-3 text-[0.9375rem] pointer-coarse:min-h-11' : 'min-h-11 px-4 text-base',
        o.value === modelValue ? 'bg-white text-on-light' : 'press text-white',
      ]"
      @click="select(i)"
      @keydown="onKeydown($event, i)"
    >
      {{ o.label }}
    </button>
  </div>
</template>
