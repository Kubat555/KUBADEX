import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { isGame } from '../lib/cartridges'
import { readJSON, writeJSON } from '../lib/storage'

const LOCALES = ['ru', 'en']
const MOTIONS = ['system', 'reduce', 'full']
// Primary language tags whose speakers get the Russian UI by default.
const RU_PRIMARY_TAGS = new Set(['ru', 'be', 'kk', 'ky', 'uz', 'tg'])

// The browser's first-choice language decides: `navigator.languages[0]`'s primary tag in the list above -> 'ru', else 'en'.
export function detectLocale(languages) {
  const primary = String(languages[0] ?? '').toLowerCase().split('-')[0]
  return RU_PRIMARY_TAGS.has(primary) ? 'ru' : 'en'
}

function browserLanguages() {
  try {
    return navigator.languages?.length ? navigator.languages : [navigator.language]
  } catch {
    return []
  }
}

export const usePrefsStore = defineStore('prefs', () => {
  const saved = readJSON('prefs', {})
  const s = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}

  // `version` (saved) is the player's game: the last real one, or National if it was picked by hand; null until the first one.
  // `current` (not saved) is the game of the address, or `version` on a page without a game. A look at a Pokémon in National
  // changes only `current`.
  const version = ref(isGame(s.version) ? s.version : null)
  const current = ref(version.value ?? 'national')
  const locale = ref(LOCALES.includes(s.locale) ? s.locale : detectLocale(browserLanguages()))
  const motion = ref(MOTIONS.includes(s.motion) ? s.motion : 'system')

  /** The router calls it with the game of the address, undefined on a page without one. */
  function enter(game) {
    if (game && game !== 'national') version.value = game
    current.value = game ?? version.value ?? 'national'
  }

  /** A cartridge picked by hand, National too. The link that was clicked opens it. */
  function choose(game) {
    version.value = game
  }

  // Only a chosen language is saved: a detected one would look like a choice on the next visit. JSON leaves `undefined` out.
  let chosenLocale = LOCALES.includes(s.locale) ? s.locale : undefined
  watch([version, locale, motion], (_, [, localeBefore]) => {
    if (locale.value !== localeBefore) chosenLocale = locale.value
    writeJSON('prefs', { version: version.value, locale: chosenLocale, motion: motion.value })
  })

  watch(locale, (lang) => {
    document.documentElement.lang = lang
  }, { immediate: true })

  // <html data-motion>; the attribute is absent for 'system' so only the OS setting applies.
  watch(motion, (setting) => {
    const root = document.documentElement
    if (setting === 'system') root.removeAttribute('data-motion')
    else root.dataset.motion = setting
  }, { immediate: true })

  // <html data-game>: the colours of the game, see styles/games.css
  watch(current, (game) => {
    document.documentElement.dataset.game = game
  }, { immediate: true })

  return { version, current, locale, motion, enter, choose }
})
