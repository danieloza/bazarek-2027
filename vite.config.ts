import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { createRequire } from 'node:module'
import book from './src/lang/en'

const require = createRequire(import.meta.url)
const { createSkinPricesHandler } = require('./api/skin-prices.cjs')
const { createMarketPricesHandler } = require('./api/market-prices.cjs')
const { createCompanyFactsHandler } = require('./api/company-facts.cjs')
// Te same funkcje, które na serwerze Vercela stoją pod /api.
const doors = {
  '/api/skin-prices': createSkinPricesHandler(require('./public/dzikie.json').skins),
  '/api/market-prices': createMarketPricesHandler(),
  '/api/company-facts': createCompanyFactsHandler(),
}

// Nagłówki plików strony na Cloudflare. Obca strona nie może osadzić gry w ramce i wyłudzać kliknięć zalogowanych.
// Pliki w assets mają skrót treści w nazwie, więc przeglądarka może je trzymać na stałe.
const headers = `/*
  Content-Security-Policy: frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
/assets/*
  Cache-Control: public, max-age=31536000, immutable
`

// Podgląd linku na LinkedIn albo Slacku czyta sam plik, zanim ruszy kod. Pod /en stoi więc ta sama strona z angielskim
// opisem, a słowa bierze z tego samego słownika co reszta.
const english = (html: string) =>
  html
    .replace('<html lang="pl">', '<html lang="en">')
    .replace(/(<title>)([^<]+)|(content=")([^"]+)/g, (all, a, title, b, text) =>
      book[title ?? text] ? (a ?? b) + book[title ?? text] : all,
    )
    .replace(/podglad-\w+\.jpg/g, 'podglad-en-95af71580c.jpg')

export default defineConfig(({ mode }) => ({
  base: './',
  // `npm run pokaz` dokłada wymyślony sezon: 300 graczy z wynikami i podgląd etapów. Zwykła strona go nie ma.
  // `npm run build:serwer` włącza prawdziwe logowanie i serwer gry. Idzie na Cloudflare razem z katalogiem worker.
  define: { __POKAZ__: mode === 'pokaz', __SERWER__: mode === 'serwer' },
  // Oba serwery mogą działać naraz, a wspólna pamięć podręczna psułaby się przy każdym starcie drugiego.
  cacheDir: mode === 'pokaz' || mode === 'serwer' ? 'node_modules/.vite-' + mode : undefined,
  build: { outDir: mode === 'serwer' ? 'dist-serwer' : 'dist', modulePreload: false, cssCodeSplit: false },
  // Skrypt pakujący zapisuje tu paczki ZIP. Próba obserwowania zablokowanego pliku wyłączała serwer.
  server: { watch: { ignored: ['**/qa/**', '**/*.zip', '**/tests/.results/**'] } },
  plugins: [react(), tailwind(), mode === 'serwer' && {
    name: 'naglowki',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: headers })
    },  }, {
    name: 'angielska',
    enforce: 'post',
    generateBundle(_, bundle) {
      const page = bundle['index.html']
      if (page?.type === 'asset')
        this.emitFile({ type: 'asset', fileName: 'en.html', source: english(String(page.source)) })
    },
  }, {
    name: 'api',
    configureServer(server) {
      for (const [path, door] of Object.entries(doors)) server.middlewares.use(path, door)
    },
    configurePreviewServer(server) {
      for (const [path, door] of Object.entries(doors)) server.middlewares.use(path, door)
    },
  }],
}))
