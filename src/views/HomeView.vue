<script setup>
// The home page: the game you play as a poster, under it all games to pick another one, and the quiz.
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNavLinks } from '../composables/useNavLinks'
import { artUrl } from '../lib/api'
import { cartridge } from '../lib/cartridges'
import { boxUrl, HERO } from '../lib/covers'
import { dexLabel, dexSize } from '../lib/gameDex'
import { lineEm, wordEm } from '../lib/titleSize'
import { usePrefsStore } from '../stores/prefs'
import GameWall from '../components/GameWall.vue'
import WhosThat from '../components/WhosThat.vue'
import Btn from '../components/ui/Btn.vue'
import Icon from '../components/ui/Icon.vue'

const { t } = useI18n()
const prefs = usePrefsStore()

// Read once, when the page opens: a click on a cover changes the player's game at once, and this page, which is still there
// until the next one has loaded, must not change under the finger. For the same reason it has its own `data-game` and ground.
const last = cartridge(prefs.version) // undefined on the first visit
const game = last?.slug ?? 'national'
const isNational = game === 'national'
const { to, tools } = useNavLinks()
const links = to.value // the Pokédex with its last filters
const shortcuts = ['map', 'bosses'].filter((name) => tools.value.includes(name))

// How large the title is: a name of one word fills its column ("X" and "Red" would be lost there otherwise), a longer one
// breaks into two lines, where "Let’s Go," and "Black 2" stay together. A comma and the accent of "Pokémon" need more room
// between the lines.
const title = computed(() => last?.name.replace('’s Go', '’s\u00a0Go').replace(' 2', '\u00a02') ?? t('home.first'))
const TRACKING = 0.98 // the letters stand 0.01em closer together than usual
const titleEm = computed(() => TRACKING * (last ? wordEm(title.value) : lineEm(title.value.slice(title.value.indexOf(' ') + 1))))
const titleSize = computed(() => {
  if (!last) return '[--max:5.25rem] sm:[--max:8.25rem]'
  if (title.value.includes(' ')) return '[--max:7.5rem] sm:[--max:9.375rem] lg:[--max:14.125rem]'
  return '[--max:10rem] sm:[--max:12rem] lg:[--max:18.75rem]'
})

const facts = computed(() => (isNational
  ? [t('home.national', { n: dexSize(game) }), t('home.nationalRules')]
  : [t('home.dex', { dex: dexLabel(game, last.defaultDex, t), n: dexSize(game) }), t('home.rules')]))

// The box cover stands at the left of the artwork on a phone and at the right on wider screens. Where it would hide the face
// of the Pokémon, it stands at the other end. A low screen cuts the artwork at the bottom, so there the cover reaches more faces.
const hero = HERO[game]
const phoneRight = ['pikachu', 'suicune', 'kyogre', 'giratina-origin', 'kyogre-primal', 'necrozma-dusk', 'zamazenta-crowned', 'zygarde-50'].includes(hero)
const wideLeft = ['groudon', 'zacian-crowned'].includes(hero)
const lowLeft = ['ho-oh', 'dialga', 'kyurem-black', 'xerneas', 'yveltal', 'groudon-primal', 'solgaleo', 'lunala', 'pikachu-starter', 'koraidon'].includes(hero)

const FAN = ['red', 'emerald', 'x'] // the covers of the first visit

// a picture that does not come leaves no broken frame on the poster
const hide = ({ target }) => { target.hidden = true }

const wall = ref(null)
function showWall() {
  wall.value.scrollIntoView()
  wall.value.querySelector('a').focus({ preventScroll: true })
}
</script>

<template>
  <div :data-game="game" class="bg-ground">
    <section class="on-stripes relative overflow-clip">
      <!-- the least height follows the artwork (50vw), in px like the artwork: in a lower poster the cover climbs onto the face -->
      <div
        class="poster wrap grid pt-7 sm:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] sm:items-center sm:pt-12 sm:pb-13"
        :class="last ? 'sm:min-h-[max(400px,46.875vw)] xl:min-h-[600px] xl:pt-18 xl:pb-19' : 'pb-8'"
      >
        <div class="@container relative z-1 flex flex-col items-start gap-3.5 sm:gap-4.5 lg:gap-5.5">
          <p v-if="last" class="text-base leading-normal font-semibold lg:text-[1.1875rem]">{{ t(isNational ? 'home.yourDex' : 'home.yourGame') }}</p>
          <h1
            class="title-fit font-display tracking-[-0.01em] text-balance"
            :class="[titleSize, /[,é]/.test(title) ? 'leading-[0.9]' : 'leading-[0.78]']"
            :style="{ '--em': titleEm }"
          >{{ title }}</h1>
          <p class="text-[1.0625rem] leading-[1.4] font-medium text-pretty sm:text-lg lg:max-w-150 lg:text-[1.3125rem]">
            <template v-if="last">{{ facts[0] }}<br>{{ facts[1] }}</template>
            <template v-else>{{ t('home.firstHint') }}</template>
          </p>
          <div class="mt-1 flex flex-wrap gap-2 lg:gap-3">
            <template v-if="last">
              <!-- up to 1023px three buttons fit one row only with the short label -->
              <Btn :to="links.pokedex" primary class="max-sm:px-4 sm:max-lg:px-4">
                <span v-if="shortcuts.length" class="lg:hidden">{{ t('nav.pokedex') }}</span>
                <span :class="{ 'max-lg:hidden': shortcuts.length }">{{ t('home.open') }}</span>
                <Icon name="arrow-right" class="max-[349px]:hidden" />
              </Btn>
              <Btn v-for="name in shortcuts" :key="name" :to="links[name]" class="max-sm:px-4 sm:max-lg:px-4">{{ t(`nav.${name}`) }}</Btn>
            </template>
            <template v-else>
              <Btn primary class="max-sm:px-3.5 sm:max-lg:px-3.5" @click="showWall">{{ t('switcher.choose') }}<Icon name="arrow-right" class="rotate-90 max-[374px]:hidden sm:max-md:hidden" /></Btn>
              <Btn to="/national/pokedex" class="max-sm:px-3.5 sm:max-lg:px-3.5" @click="prefs.choose('national')">{{ t('home.firstNational') }}</Btn>
            </template>
          </div>
        </div>

        <div v-if="last" class="relative mt-2 h-[292px] sm:static sm:m-0 sm:h-auto">
          <img
            :src="artUrl(hero)"
            alt=""
            width="475"
            height="475"
            fetchpriority="high"
            class="artwork absolute top-[-14px] size-[350px] max-w-none object-contain select-none"
            :class="[phoneRight ? 'max-sm:left-[-16px]' : 'max-sm:right-[-40px]', hero.endsWith('-starter') ? 'sm:[--size:min(46vw,650px)]' : 'sm:[--size:min(50vw,720px)]']"
            @error="hide"
          />
          <img
            v-if="!isNational"
            :src="boxUrl(game)"
            :alt="t('home.box', { name: last.name })"
            class="box absolute rounded-[5px]"
            :class="[
              phoneRight ? 'max-sm:right-0 max-sm:rotate-5' : 'max-sm:left-0 max-sm:-rotate-5',
              wideLeft ? 'sm:left-[calc(50%+44px)] sm:-rotate-5' : 'sm:right-[max(24px,50%-656px)] sm:rotate-5 xl:right-[max(64px,50%-656px)]',
              { 'low-left': lowLeft },
            ]"
            @error="hide"
          />
        </div>
        <div v-else class="flex items-center justify-end max-sm:hidden">
          <img
            v-for="(slug, i) in FAN" :key="slug"
            :src="boxUrl(slug)"
            alt=""
            @error="hide"
            class="fan rounded-[5px]"
            :class="['-mr-[5%] -rotate-9', 'z-1', '-ml-[5%] rotate-9'][i]"
          />
        </div>
      </div>
    </section>

    <section ref="wall" aria-labelledby="pick" class="wrap flex flex-col gap-5.5 pt-10 pb-11 lg:gap-8.5 lg:pt-18 lg:pb-20">
      <div class="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between lg:gap-6">
        <h2 id="pick" class="shrink-0 font-display text-[3.5rem] lg:text-[5.5rem]">{{ t('switcher.choose') }}</h2>
        <p class="text-base leading-[1.4] text-pretty text-soft xl:text-lg">{{ t('home.wallHint') }}</p>
      </div>
      <GameWall
        class="wall"
        :current="last?.slug"
        :to="(slug) => `/${slug}/pokedex`"
        @pick="prefs.choose"
      />
    </section>

    <WhosThat :game="game" />
  </div>
</template>

<style scoped>
/* The Pokémon and the box of the game. `filter`, not a `box-shadow`: the boxes of the Switch have transparent corners. */
@media (width >= 40rem) {
  .artwork { top: max(-24px, 50% - var(--size) / 2); right: max(-20px, 50% - 740px); width: var(--size); height: var(--size); }
}
.box { bottom: 24px; max-width: min(34vw, 128px); max-height: min(44vw, 168px); filter: drop-shadow(0 12px 18px rgb(0 0 0 / 0.45)); }
@media (width >= 40rem) {
  .box { bottom: 32px; max-width: min(18vw, 224px); max-height: min(22vw, 290px); filter: drop-shadow(0 20px 28px rgb(0 0 0 / 0.45)); }
}
@media (width >= 80rem) { .box { bottom: 44px; } }
.fan { width: min(15vw, 215px); filter: drop-shadow(0 14px 20px rgb(0 0 0 / 0.45)); }
.wall {
  grid-template-columns: repeat(4, minmax(0, 1fr)); column-gap: 0.5rem; row-gap: 0.875rem; font-size: 0.78rem;
  @media (width >= 480px) { grid-template-columns: repeat(6, minmax(0, 1fr)); }
  @media (width >= 40rem) { column-gap: 0.75rem; row-gap: 1.125rem; font-size: 0.875rem; line-height: calc(1.25 / 0.875); }
  @media (width >= 64rem) { grid-template-columns: repeat(8, minmax(0, 1fr)); column-gap: 1rem; row-gap: 1.375rem; }
  @media (width >= 80rem) { font-size: 0.9375rem; }
}

/* a phone on its side: the main button is on the first screen */
@media (width >= 640px) and (height < 500px) {
  .poster { min-height: 290px; padding-block: 1.5rem; }
  h1 { --max: 5.5rem; }
  .low-left { right: auto; left: calc(50% + 44px); rotate: -5deg; }
}
</style>
