import { createRouter, createWebHistory, START_LOCATION } from 'vue-router'
import { loadIndex } from './lib/api'
import { GAME_SLUGS, GEN3_GAMES, hasTools, isGame } from './lib/cartridges'
import { pageEntered, pageEntering } from './lib/pageTransition'
import { gameOfRegion, speciesPath } from './lib/paths'
import { usePrefsStore } from './stores/prefs'

// Longest wait for the page transition before the window is scrolled anyway.
// The out-in transition alone takes about 310 ms at 60 fps (leave + enter), and longer on a slow phone,
// so the cap is generous: after-enter normally comes first, and the cap only matters when no transition runs.
const PAGE_ENTER_TIMEOUT_MS = 1000

// The "Motion: less" setting (<html data-motion="reduce">), or the OS preference unless the setting says "full".
function reducedMotion() {
  const setting = document.documentElement.dataset.motion
  if (setting) return setting === 'reduce'
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

// `signal`: pageEntering() or pageEntered()
function orTimeout(signal) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, PAGE_ENTER_TIMEOUT_MS)
    signal.then(() => {
      clearTimeout(timer)
      resolve()
    })
  })
}

// Resolves when the page of `to` can take the saved position; before that the out-in transition still shows the old page.
// A page with `meta.kept` comes back from KeepAlive with all its content, so it is scrolled while it is still transparent,
// unless it is not tall enough yet (it was evicted and loads anew). Any other page can grow for a moment after it has
// entered, and the browser would shift the position with it: there the end of the transition is awaited.
function readyToScroll(to, top) {
  const entered = orTimeout(pageEntered())
  if (!to.meta?.kept) return entered
  const isTall = () => document.documentElement.scrollHeight >= top + window.innerHeight
  return Promise.race([entered, pageEntering().then(() => (isTall() ? undefined : entered))])
}

/**
 * The page a route shows, for the key under KeepAlive and for the scroll rule below: two routes with the same key are one
 * page that is updated without a transition. With `meta.perGame` every game has a page of its own.
 */
export const pageKey = (route) => (route.meta?.perGame ? `${route.name}:${route.params.game}` : route.name)

// the same Pokémon or tool in another game (the game tabs), where the page keeps its layout: that of the five Gen 3 games
const isSameScreen = (to, from) =>
  to.params?.slug === from.params?.slug && hasTools(to.params?.game) && hasTools(from.params?.game)

let lastScroll = 0

export function scrollBehavior(to, from, saved) {
  // only the query changed (filters): stay where the user is
  if (to.path === from.path) return false
  const request = ++lastScroll
  // the same page: no transition, so there is nothing to wait for
  if (pageKey(to) === pageKey(from)) {
    if (saved) return saved
    if (isSameScreen(to, from)) return false
    return to.name === 'pokemon' && !reducedMotion() ? { top: 0, behavior: 'smooth' } : { top: 0 }
  }
  // The first page of a visit has no transition either. Any other one opens at the top once it is there: until then the old
  // page is still on screen, and a long grid would jump to a place where it has no cards yet.
  if (!saved && from === START_LOCATION) return { top: 0 }
  const ready = saved ? readyToScroll(to, saved.top) : orTimeout(pageEntering())
  // a position that comes late must not land on the page of a newer navigation
  return ready.then(() => (request === lastScroll ? (saved ?? { top: 0 }) : false))
}

// --- addresses from the time when the site had five games and no game in the path ---

const OLD_GRID_KEYS = ['q', 'type', 'game', 'dex', 'sort']
const first = (value) => [value].flat()[0] // vue-router gives a repeated param (`?a=1&a=2`) as an array

/** The last game if it has the tools, else Emerald. */
function toolGame() {
  const { version } = usePrefsStore()
  return hasTools(version) ? version : 'emerald'
}

/** `/?type=water` was the grid. It listed all Pokémon unless `dex` said otherwise. */
function oldGrid({ query: { game: rawGame, ...query } }) {
  const { version } = usePrefsStore()
  const game = first(rawGame)
  const dex = first(query.dex) ?? 'national'
  const target = isGame(game) ? game : (gameOfRegion(dex, version) ?? version ?? 'emerald')
  return { path: `/${target}/pokedex`, query: { ...query, dex } }
}

/** `/moves?type=fire`; `region` was a key of the map, now the game decides it. */
function oldTool(path, { query: { region, ...query } }) {
  return { path: `/${gameOfRegion(first(region), usePrefsStore().version) ?? toolGame()}/${path}`, query }
}

/** `/pokemon/25?game=firered`: the number becomes a name; one that is not in the dex leads to the 404 of the entry page. */
async function oldEntry({ params: { id }, query: { game: rawGame, ...query } }) {
  const game = isGame(first(rawGame)) ? first(rawGame) : toolGame()
  try {
    const mon = (await loadIndex()).find((p) => p.id === Number(id))
    return { path: mon ? speciesPath(game, mon.name) : `/${game}/pokemon/${id}`, query }
  } catch {
    return `/${game}/pokedex` // the index did not load: that page says so and has a retry
  }
}

// --- routes ---

// The games are listed in the pattern, so an unknown one is a 404 without any guard.
const GAME = `/:game(${GAME_SLUGS.join('|')})`
const GEN3 = `/:game(${GEN3_GAMES.join('|')})`

const TOOLS = [
  { path: 'map', name: 'map', component: () => import('./views/MapExplorerView.vue'), kept: true },
  { path: 'moves', name: 'moves', component: () => import('./views/MovedexView.vue'), kept: true },
  { path: 'bosses', name: 'bosses', component: () => import('./views/BossesView.vue') },
  { path: 'ev-training', name: 'ev', component: () => import('./views/EvHotspotsView.vue') },
  { path: 'compare', name: 'compare', component: () => import('./views/CompareView.vue') },
  { path: 'team', name: 'team', component: () => import('./views/TeamView.vue') },
]

// A page gets its game as the prop `game` and reads it only from there: a page hidden by KeepAlive keeps its props, while
// `route.params.game` and the store go on to the game of the page on screen.
//
// `meta.titleKey`: i18n key of the page title; App.vue sets "<title> · <game> — KUBADEX" once the navigation is confirmed.
// `meta.perGame`: one kept page per game. `meta.kept`: KeepAlive keeps the page (CACHED_PAGES in App.vue).
const router = createRouter({
  history: createWebHistory(),
  sensitive: true, // or /Emerald/moves would open the page with an unknown game "Emerald"; the 404 below lower-cases it
  scrollBehavior,
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('./views/HomeView.vue'),
      meta: { titleKey: 'nav.home' },
      beforeEnter: (to) => !OLD_GRID_KEYS.some((key) => key in to.query) || oldGrid(to),
    },
    { path: GAME, redirect: ({ params }) => `/${params.game}/pokedex` },
    {
      path: `${GAME}/pokedex`,
      name: 'pokedex',
      component: () => import('./views/PokedexView.vue'),
      props: true,
      meta: { titleKey: 'nav.pokedex', perGame: true, kept: true },
    },
    {
      // no titleKey: the entry page sets its title itself (and its own 404 / error title)
      path: `${GAME}/pokemon/:slug([a-z0-9-]+)`, // with a capital letter it goes to the 404 below, which lower-cases it
      name: 'pokemon',
      component: () => import('./views/PokemonView.vue'),
      props: ({ params, query }) => ({ ...params, form: first(query.form) }),
    },
    ...TOOLS.map(({ path, name, component, kept }) => ({
      path: `${GEN3}/${path}`,
      name,
      component,
      props: true,
      meta: { titleKey: `nav.${name}`, kept },
    })),
    // the other games have no tools
    {
      path: `${GAME}/:tool(${TOOLS.map(({ path }) => path).join('|')})`,
      redirect: ({ params }) => ({ path: `/${params.game}/pokedex`, query: {} }),
    },
    { path: '/settings', name: 'settings', component: () => import('./views/SettingsView.vue'), meta: { titleKey: 'nav.settings' } },
    ...TOOLS.map(({ path }) => ({ path: `/${path}`, redirect: (to) => oldTool(path, to) })),
    { path: '/pokemon/:id(\\d+)', name: 'old-entry', beforeEnter: oldEntry },
    // an unknown address shows a 404 page under that address instead of silently opening the Pokédex
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('./views/NotFoundView.vue'),
      meta: { titleKey: 'errors.notFound' },
      beforeEnter: ({ path, query, hash }) => path === path.toLowerCase() || { path: path.toLowerCase(), query, hash },
    },
  ],
})

// The game of the address becomes the game of the header, the menu and the colours. On the first load that happens before
// the page is there: its code may take a second, and until then they would show the game of the last visit.
const enterGame = (to) => usePrefsStore().enter(to.params.game)
router.beforeEach((to, from) => {
  if (from === START_LOCATION) enterGame(to)
})
router.afterEach((to, from, failure) => {
  if (!failure) enterGame(to)
})

export default router
