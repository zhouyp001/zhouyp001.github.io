import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: process.env.PORTAL_BASE || '/',
  build: { outDir: process.env.PORTAL_OUT || 'dist' },
  ssgOptions: { includedRoutes: paths => paths.filter(path => !path.includes(':') && !path.endsWith('.html')) },
  plugins: [vue()],
})
