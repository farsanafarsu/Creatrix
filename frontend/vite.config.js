import { defineConfig } from 'vite'

// Plain HTML/CSS/JS app: Vite only serves and bundles it (no framework plugins).
export default defineConfig({
  server: { port: 5173 },
  build: { chunkSizeWarningLimit: 900 },
})
