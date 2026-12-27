import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { createSkinPricesHandler } = require('./api/skin-prices.cjs')
const { createMarketPricesHandler } = require('./api/market-prices.cjs')
// Te same funkcje, które na serwerze Vercela stoją pod /api.
const doors = {
  '/api/skin-prices': createSkinPricesHandler(require('./public/dzikie.json').skins),
  '/api/market-prices': createMarketPricesHandler(),
}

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
  plugins: [react(), tailwind(), {
    name: 'api',
    configureServer(server) {
      for (const [path, door] of Object.entries(doors)) server.middlewares.use(path, door)
    },
    configurePreviewServer(server) {
      for (const [path, door] of Object.entries(doors)) server.middlewares.use(path, door)
    },
  }],
}))
