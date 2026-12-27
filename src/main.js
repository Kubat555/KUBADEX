import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { migrateLegacy } from './lib/storage'
import { usePrefsStore } from './stores/prefs'
import { i18n } from './i18n'
import './styles/main.css'

migrateLegacy() // move pre-v2 `dex3-*` keys before any store reads storage

const pinia = createPinia()
const app = createApp(App).use(pinia).use(router).use(i18n)
usePrefsStore(pinia) // create it up front so <html data-motion> and <html data-game> are set on every route, not only where a view reads prefs
// English only until the site is translated again: i18n starts in it, and the language of the visitor stays saved as it is.
document.documentElement.lang = 'en'
// A picture that does not load leaves its place empty, without the broken frame of the browser. For every <img> of the site at
// once: these events do not bubble, so they are caught on the way down. `load` brings an element back whose `src` has changed.
document.addEventListener('error', ({ target }) => {
  if (target instanceof HTMLImageElement) target.style.visibility = 'hidden'
}, true)
document.addEventListener('load', ({ target }) => {
  if (target instanceof HTMLImageElement) target.style.visibility = ''
}, true)
app.mount('#app')
