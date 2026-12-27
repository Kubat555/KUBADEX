import { computed, onActivated, onBeforeUnmount, onDeactivated, ref, watch } from 'vue'

/**
 * Which rows of a long card grid are in the page: `from` up to `to` (not included), those in view and `overscan` more on each
 * side. The window scrolls. All rows are `rowHeight()` high, the gap included; `count()` is the number of cards. The refs `cols`
 * and `rem` get the number of columns and the font size of the page (the user can change it in the browser): `rowHeight()` may
 * depend on them.
 *
 * `box` has the height of all `total` rows, `grid` is the CSS grid in it with the cards of these rows, moved down by `from`
 * rows. The number of columns is read from the grid, so the breakpoints stay in its classes. Both elements may come and go
 * with the state of the page: loading, an error, an empty list.
 */
export function useWindowRows(box, grid, { cols, rem, count, rowHeight, overscan = 2 }) {
  const first = ref(0) // the rows in view
  const last = ref(0)
  const total = computed(() => Math.ceil(count() / cols.value))
  // a shorter list can come before its scroll event: `first` may be past the end for a moment
  const from = computed(() => Math.max(0, Math.min(first.value, total.value) - overscan))
  const to = computed(() => Math.min(last.value + overscan, total.value))

  let isShown = true // false while KeepAlive keeps the page hidden
  let covered = 0 // px at the top of the window under the sticky header
  let topItem = 0 // a card of the row at the top; it stays the same one as long as it is in that row

  const topOfBox = () => box.value.getBoundingClientRect().top
  const rowAtTop = () => Math.max(0, Math.floor((covered - topOfBox() + 1) / rowHeight())) // + 1: the browser rounds positions
  const rowOfTopItem = () => Math.floor(topItem / cols.value)

  function update() {
    const top = topOfBox()
    first.value = Math.max(0, Math.floor(-top / rowHeight()))
    last.value = Math.max(0, Math.ceil((window.innerHeight - top) / rowHeight()))
  }
  function onScroll() {
    update()
    const row = rowAtTop()
    if (row !== rowOfTopItem()) topItem = row * cols.value
  }
  function measure() {
    cols.value = getComputedStyle(grid.value).gridTemplateColumns.split(' ').length
    const { fontSize, scrollPaddingTop } = getComputedStyle(document.documentElement)
    rem.value = parseFloat(fontSize)
    covered = parseFloat(scrollPaddingTop) || 0 // 'auto' where nothing is sticky
  }
  function onResize() {
    measure()
    update()
  }

  // Another font size is no `resize` of the window, but it changes the margins of the page and so the width of the box. The
  // answer changes the box again, so it waits for the next frame: an observer must not do that.
  const observer = new ResizeObserver(() => requestAnimationFrame(() => { if (isShown && box.value) onResize() }))

  // A hidden page must not follow the scrolling of the page on screen: detached elements are at 0.
  function start() {
    if (!isShown || !box.value) return
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    observer.observe(box.value)
    measure()
    onScroll()
  }
  function stop() {
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onResize)
    observer.disconnect()
  }
  watch(box, (el) => (el ? start() : stop()), { flush: 'post' })
  onActivated(() => {
    isShown = true
    start()
  })
  onDeactivated(() => {
    isShown = false
    stop()
  })
  onBeforeUnmount(stop)

  // A turned phone has another number of columns, a zoomed page may have rows of another height: the Pokémon at the top
  // stays there, and turning back leads to the same place.
  watch([cols, rowHeight], () => {
    if (!isShown || !box.value) return
    if (topItem && rowOfTopItem() !== rowAtTop()) {
      window.scrollTo(0, window.scrollY + topOfBox() + rowOfTopItem() * rowHeight() - covered)
    }
    update()
  }, { flush: 'post' })
  // A shorter list moves the window, and its scroll event comes a frame later.
  watch(count, () => { if (isShown && box.value) update() }, { flush: 'post' })

  return { total, from, to }
}
