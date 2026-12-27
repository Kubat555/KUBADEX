import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { hasTools } from '../lib/cartridges'
import { readJSON } from '../lib/storage'
import { usePrefsStore } from '../stores/prefs'

// The last query of a page in this tab, kept in sessionStorage by that page (only an object can be a query).
function lastQuery(key) {
  const saved = readJSON(key, {}, 'session')
  return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
}

const TOOLS = ['map', 'moves', 'bosses', 'ev', 'compare', 'team']

/**
 * The menu of the current game, shared by the header (>= 640px) and the bottom bar (< 640px).
 * `tools` are the entries it has besides the Pokédex: all of them for the five Gen 3 games, none for the others.
 * `to[name]` is the link of an entry (`name` = route name, label `nav.<name>`); `section` is the entry the current page
 * belongs to (a pokemon entry belongs to the Pokédex).
 */
export function useNavLinks() {
  const route = useRoute()
  const prefs = usePrefsStore()

  // A look at a Pokémon in National leaves the player's game as it is, so its tools stay in the menu and lead back to it.
  const toolGame = computed(() => (prefs.current === 'national' ? prefs.version : prefs.current))
  const tools = computed(() => (hasTools(toolGame.value) ? TOOLS : []))
  const tool = (path) => `/${toolGame.value}/${path}`

  // Pokédex and Compare return to the last view of this tab. Storage is not reactive,
  // so the stored queries are read again after every navigation (a filter change is a navigation too).
  // On the page itself its URL is that view: the page may store it only after this watcher has run
  // (Back to an older query, a first visit that mounts the page after the transition).
  const pokedexQuery = ref({})
  const compareQuery = ref({})
  watch(() => [route.fullPath, prefs.current], () => {
    pokedexQuery.value = route.name === 'pokedex' ? route.query : lastQuery(`last-query:pokedex:${prefs.current}`)
    compareQuery.value = route.name === 'compare' ? route.query : lastQuery('last-query:compare')
  }, { immediate: true })

  const to = computed(() => ({
    pokedex: { path: `/${prefs.current}/pokedex`, query: pokedexQuery.value },
    map: tool('map'),
    moves: tool('moves'),
    bosses: tool('bosses'),
    ev: tool('ev-training'),
    compare: { path: tool('compare'), query: compareQuery.value },
    team: tool('team'),
    home: '/',
    settings: '/settings',
  }))

  const section = computed(() => (route.name === 'pokemon' ? 'pokedex' : route.name))

  return { tools, to, section }
}
