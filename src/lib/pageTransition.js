// Lets the router wait for the page transition: App.vue calls onPageEnter() from <Transition @enter> (the new page is in the
// document, still transparent) and onPageAfterEnter() from @after-enter (it is fully shown). scrollBehavior awaits one of
// them, so a saved scroll position is applied to the new page and not to the one still fading out.

function signal() {
  let waiters = []
  const wait = () => new Promise((resolve) => waiters.push(resolve))
  const send = () => {
    const done = waiters
    waiters = []
    for (const resolve of done) resolve()
  }
  return [wait, send]
}

export const [pageEntering, onPageEnter] = signal()
export const [pageEntered, onPageAfterEnter] = signal()
