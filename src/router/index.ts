import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

/**
 * Rotas por visão (RF-G1, RF-G4). O estado de navegação completo (ano, mês,
 * pagina, ordenação, busca, filtros) será sincronizado com a URL em cada visão
 * nos próximos marcos (RT-8).
 */
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      component: () => import('@/views/LoginView.vue'),
      meta: { publica: true, titulo: 'Entrar' },
    },
    { path: '/', redirect: '/calendario' },
    {
      path: '/calendario',
      component: () => import('@/views/CalendarioView.vue'),
      meta: { titulo: 'Calendário' },
    },
    {
      path: '/tabela',
      component: () => import('@/views/TabelaView.vue'),
      meta: { titulo: 'Tabela' },
    },
    {
      path: '/kanban',
      component: () => import('@/views/KanbanView.vue'),
      meta: { titulo: 'Kanban de conflitos' },
    },
    {
      path: '/dashboard',
      component: () => import('@/views/DashboardView.vue'),
      meta: { titulo: 'Dashboard' },
    },
    {
      path: '/importacao',
      component: () => import('@/views/ImportacaoView.vue'),
      meta: { titulo: 'Importação de CSV', requerAdmin: true },
    },
    {
      path: '/admin',
      component: () => import('@/views/AdminView.vue'),
      meta: { titulo: 'Administração', requerAdmin: true },
    },
    { path: '/:caminho(.*)*', redirect: '/calendario' },
  ],
})

router.beforeEach(async (para) => {
  const auth = useAuthStore()
  await auth.inicializar()

  if (para.meta.publica !== true) {
    if (!auth.autenticado()) return { path: '/login', query: { de: para.fullPath } }
    if (para.meta.requerAdmin === true && !auth.eAdmin) return { path: '/calendario' }
  }
  if (para.meta.publica === true && auth.autenticado()) return { path: '/calendario' }

  if (typeof para.meta.titulo === 'string') {
    document.title = `${para.meta.titulo} · Agenda SEMSC`
  }
  return true
})
