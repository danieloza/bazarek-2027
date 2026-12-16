import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { createSkinPricesHandler } = require('./api/skin-prices.cjs')
const skinPrices = createSkinPricesHandler(require('./public/dzikie.json').skins)

export default defineConfig({
  base: './',
  build: { modulePreload: false, cssCodeSplit: false },
  // Skrypt pakujący zapisuje tu paczki ZIP. Próba obserwowania zablokowanego pliku wyłączała serwer.
  server: { watch: { ignored: ['**/qa/**', '**/*.zip', '**/tests/.results/**'] } },
  plugins: [react(), tailwind(), {
    name: 'skin-prices',
    configureServer(server) {
      server.middlewares.use('/api/skin-prices', skinPrices)
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/skin-prices', skinPrices)
    },
  }],
})
