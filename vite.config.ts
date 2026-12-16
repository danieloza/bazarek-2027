import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  build: { modulePreload: false, cssCodeSplit: false },
  // Skrypt pakujący zapisuje tu paczki ZIP. Próba obserwowania zablokowanego pliku wyłączała serwer.
  server: { watch: { ignored: ['**/qa/**', '**/*.zip', '**/tests/.results/**'] } },
  plugins: [react(), tailwind()],
})
