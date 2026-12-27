// The picture that social networks show for a link to the site: public/og.jpg, 1200×630.
//   node scripts/og.mjs
// A page of its own, drawn without a server or a network: name and stripes as on the site, in the colours of Emerald, and the
// covers of the games. It is a JPEG because not every network reads AVIF or WebP. When the picture changes, give the file a
// new name here and in index.html: networks keep the old one for weeks.
import { readFile } from 'node:fs/promises'
import puppeteer from 'puppeteer'
import sharp from 'sharp'

const ROOT = new URL('../', import.meta.url)
const OUT = new URL('public/og.jpg', ROOT)
const FONTS = 'node_modules/@fontsource'

// Four in a row, neighbours of different colours. The first and the last rows are cut off by the edges.
const COVERS = [
  'ultra-moon', 'white-2', 'alpha-sapphire', 'scarlet',
  'ruby', 'gold', 'x', 'diamond',
  'yellow', 'legends-arceus', 'firered', 'black',
  'crystal', 'sword', 'sun', 'emerald',
  'red', 'legends-za', 'platinum', 'lets-go-eevee',
  'violet', 'leafgreen', 'heartgold', 'blue',
]

const read = (path, encoding) => readFile(new URL(path, ROOT), encoding)
const data = async (type, path) => `data:${type};base64,${await read(path, 'base64')}`
const face = async (family, weight, path) =>
  `@font-face { font-family: "${family}"; font-weight: ${weight}; src: url(${await data('font/woff2', path)}); }`

const covers = await Promise.all(COVERS.map((slug) => data('image/avif', `src/assets/covers/${slug}.avif`)))
const themes = await read('src/styles/games.css', 'utf8')
const emerald = themes.match(/\[data-game="?emerald"?\][^{]*\{([^}]+)\}/)[1]

const html = `<!doctype html>
<style>
  ${await face('Sofia', 900, `${FONTS}/sofia-sans-extra-condensed/files/sofia-sans-extra-condensed-latin-900-normal.woff2`)}
  ${await face('Onest', '100 900', `${FONTS}-variable/onest/files/onest-latin-wght-normal.woff2`)}
  * { box-sizing: border-box; margin: 0; }
  body { ${emerald} position: relative; width: 1200px; height: 630px; overflow: hidden; background: var(--ground); color: #fff; }
  .wall { position: absolute; top: -190px; left: 590px; display: grid; width: 764px; grid-template-columns: repeat(4, 1fr); gap: 14px; rotate: 6deg; }
  .wall img { display: block; width: 100%; border-radius: 6px; }
  .field {
    position: absolute; inset: 0 auto 0 0; display: flex; width: 640px; flex-direction: column; justify-content: center; padding-left: 64px;
    background: repeating-linear-gradient(115deg, var(--field) 0 130px, var(--stripe) 130px 260px);
    clip-path: polygon(0 0, 100% 0, calc(100% - 66px) 100%, 0 100%);
  }
  svg { width: 76px; height: 76px; }
  h1 { margin: 26px 0 0 -4px; font: 900 164px/0.78 Sofia; letter-spacing: -0.01em; }
  p { margin-top: 34px; font: 600 34px/1.35 Onest; }
</style>
<div class="wall">${covers.map((src) => `<img src="${src}" alt="">`).join('')}</div>
<div class="field">
  ${await read('public/favicon.svg', 'utf8')}
  <h1>KUBADEX</h1>
  <p>A Pokédex for every<br>main Pokémon game</p>
</div>`

const browser = await puppeteer.launch()
try {
  const page = await browser.newPage()
  await page.setViewport({ width: 1200, height: 630 })
  await page.setContent(html, { waitUntil: 'load' })
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((image) => image.decode()))
  })
  const { size } = await sharp(await page.screenshot()).jpeg({ quality: 82, mozjpeg: true }).toFile(OUT.pathname)
  console.log(`public/og.jpg: ${Math.round(size / 1000)} KB`)
} finally {
  await browser.close()
}
