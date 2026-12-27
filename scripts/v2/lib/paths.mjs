// Fixed locations of the v2 build. Everything else in scripts/v2 resolves paths from here.
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

// Build cache (git-ignored through scripts/.cache): pinned source checkouts and downloads.
export const CACHE = path.join(ROOT, 'scripts', '.cache', 'v2')
export const SRC = path.join(CACHE, 'src')
// Encoded media by sha256 of the source and the parameters, see media/encode.mjs.
export const ENC = path.join(CACHE, 'enc')

// Pinned sources inside the cache (filled by the `sources` phase, see sources.mjs).
export const POKEAPI_REPO = path.join(SRC, 'pokeapi')
export const SPRITES_REPO = path.join(SRC, 'sprites')
export const CRIES_REPO = path.join(SRC, 'cries')
export const CSV_DIR = path.join(POKEAPI_REPO, 'data', 'v2', 'csv')
export const SPRITES_DIR = path.join(SPRITES_REPO, 'sprites', 'pokemon')
export const CRIES_DIR = path.join(CRIES_REPO, 'cries', 'pokemon')

// Committed manual tables; what each one holds and where it comes from: SOURCES.md in this folder.
export const MANUAL_DIR = path.join(ROOT, 'scripts', 'sources', 'manual')
// Committed Russian names and texts, also with its own SOURCES.md.
export const RU_DIR = path.join(ROOT, 'scripts', 'sources', 'ru')

// Box covers of the games: the committed boxes and the site's pictures made of them by tools/covers.mjs.
export const COVER_SOURCES = path.join(ROOT, 'scripts', 'sources', 'covers')
export const OUT_COVERS = path.join(ROOT, 'src', 'assets', 'covers')

// Output trees: the `data` phase owns OUT_DATA and OUT_APP (imported by the site's code), the `media` phase owns OUT_MEDIA;
// each replaces its trees whole.
export const OUT_DATA = path.join(ROOT, 'public', 'data', 'v2')
export const OUT_APP = path.join(ROOT, 'src', 'data', 'v2')
export const OUT_MEDIA = path.join(ROOT, 'public', 'media', 'v2')
