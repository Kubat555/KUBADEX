import { onScopeDispose, ref } from 'vue'

/**
 * Whether a media query fits now, as a ref: for what CSS cannot decide, such as another table or the size of a sprite.
 * Everything else belongs into `sm:`, `lg:` and `@container`.
 */
export function useMedia(query) {
  const list = window.matchMedia(query)
  const fits = ref(list.matches)
  const update = () => { fits.value = list.matches }
  list.addEventListener('change', update)
  onScopeDispose(() => list.removeEventListener('change', update))
  return fits
}
