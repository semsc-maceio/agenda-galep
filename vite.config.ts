import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    allowedHosts: ['66d4-2804-14d-12ab-83d8-c203-27e6-d544-2aa9.ngrok-free.app'],
  },
  test: {
    // Os specs em e2e/ são do Playwright, não do Vitest.
    exclude: ['e2e/**', '**/node_modules/**', '**/dist/**'],
  },
})
