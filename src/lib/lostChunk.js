/**
 * For a click that needs code which did not arrive: loads the page anew if the site can be reached, else does nothing.
 * Trying the import again is no way out. The browser remembers a module that failed and does not ask for it again, and when
 * only its styles were lost, Vite would open it without them. The address keeps the page with its game and filters.
 */
export async function reloadWhenOnline() {
  const probe = `${import.meta.env.BASE_URL}favicon.svg`
  const isOnline = await fetch(probe, { method: 'HEAD', cache: 'no-store' }).then((response) => response.ok, () => false)
  if (isOnline) window.location.reload()
}
