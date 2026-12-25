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

export default defineConfig({
  base: './',
  build: { modulePreload: false, cssCodeSplit: false },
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
})
