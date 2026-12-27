import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { migrateLegacy } from './lib/storage'
import { usePrefsStore } from './stores/prefs'
import { i18n } from './i18n'
import '@fontsource-variable/onest'
import './styles/main.css'

migrateLegacy() // move pre-v2 `dex3-*` keys before any store reads storage

const pinia = createPinia()
const app = createApp(App).use(pinia).use(router).use(i18n)
usePrefsStore(pinia) // create it up front so <html data-motion> and <html data-game> are set on every route, not only where a view reads prefs
// English only until the site is translated again: i18n starts in it, and the language of the visitor stays saved as it is.
document.documentElement.lang = 'en'
app.mount('#app')
