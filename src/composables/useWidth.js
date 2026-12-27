import { onBeforeUnmount, onMounted, ref } from 'vue'

/** px of 1rem: 16, unless the browser has another font size. */
export const REM = parseFloat(getComputedStyle(document.documentElement).fontSize)
/** With a larger font a layout needs a wider screen: the factor for its limits in px, like the breakpoints of the CSS, which are in rem. */
export const FONT_SCALE = Math.max(1, REM / 16)

/**
 * The inner width of an element in px, for a layout that CSS alone cannot make (pixel sprites in whole sizes, rows that are
 * always full). It is known before the first paint, 0 before that. While the page is hidden by KeepAlive the last one stays.
 */
export function useWidth(element) {
  const width = ref(0)
  const read = () => {
    const now = element.value?.clientWidth
    if (now) width.value = now
  }
  const observer = new ResizeObserver(read)
  onMounted(() => {
    read()
    observer.observe(element.value)
  })
  onBeforeUnmount(() => observer.disconnect())
  return width
}

/** Whether the screen is narrower than `sm`: the same moment for the script and for the classes. */
export function useIsPhone() {
  const query = window.matchMedia('(width < 40rem)')
  const isPhone = ref(query.matches)
  const read = () => (isPhone.value = query.matches)
  query.addEventListener('change', read)
  onBeforeUnmount(() => query.removeEventListener('change', read))
  return isPhone
}
