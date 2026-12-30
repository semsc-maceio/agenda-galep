import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

/**
 * Árvore de dependências do exceljs. Ela só é alcançável pelo import()
 * dinâmico da exportação; sem um chunk próprio, o manualChunks genérico a
 * juntaria ao `vendor` e aumentaria o carregamento inicial da TabelaView.
 */
const MODULOS_EXCELJS = [
  'exceljs',
  'archiver',
  'dayjs',
  'fast-csv',
  'jszip',
  'readable-stream',
  'saxes',
  'tmp',
  'unzipper',
  'uuid',
]

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    allowedHosts: ['87dd-2804-14d-12ab-83d8-c203-27e6-d544-2aa9.ngrok-free.app'],
  },
  build: {
    cssCodeSplit: true,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules')) {
            if (MODULOS_EXCELJS.some((pacote) => id.includes(`node_modules/${pacote}/`))) {
              return 'exceljs'
            }
            if (id.includes('vue') || id.includes('vue-router') || id.includes('pinia')) {
              return 'vue-vendor'
            }
            if (id.includes('@supabase/supabase-js')) {
              return 'supabase-vendor'
            }
            if (id.includes('leaflet')) {
              return 'leaflet-vendor'
            }
            return 'vendor'
          }
          if (id.includes('views/DashboardView.vue')) return 'dashboard'
          if (id.includes('views/AdminView.vue')) return 'admin'
          if (id.includes('views/ImportacaoView.vue')) return 'importacao'
          if (id.includes('views/KanbanView.vue')) return 'kanban'
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
  test: {
    // Os specs em e2e/ são do Playwright, não do Vitest.
    exclude: ['e2e/**', '**/node_modules/**', '**/dist/**'],
    // Valores fictícios para os módulos que importam o cliente Supabase sem
    // depender do .env.local (ausente no CI). Nenhuma chamada de rede é feita.
    env: {
      VITE_SUPABASE_URL: 'http://localhost:54321',
      VITE_SUPABASE_ANON_KEY: 'chave-anon-de-teste',
    },
  },
})
