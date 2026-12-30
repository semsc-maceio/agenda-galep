import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { VISAOES } from '@/types/visao'
import type { VisaoId } from '@/types/visao'

/** Lógica da barra superior (RF-G1): visão ativa, usuário logado e sair. */
export function useAppShell() {
  const rota = useRoute()
  const roteador = useRouter()
  const auth = useAuthStore()

  const visaoAtiva = computed<VisaoId>(() => {
    const primeira = rota.path.split('/')[1] ?? ''
    return (VISAOES.find((v) => v.id === primeira)?.id ?? 'calendario') as VisaoId
  })

  const adminAtivo = computed<boolean>(() => rota.path.startsWith('/admin'))

  const rotaPublica = computed<boolean>(() => rota.meta.publica === true)
  const perfilAberto = ref<boolean>(false)

  function trocarVisao(id: VisaoId): void {
    const visao = VISAOES.find((v) => v.id === id)
    if (visao !== undefined) void roteador.push(visao.caminho)
  }

  function sair(): void {
    void auth.sair().then(() => roteador.push('/login'))
  }

  function abrirAdmin(): void {
    void roteador.push('/admin')
  }

  function abrirPerfil(): void {
    perfilAberto.value = true
  }

  function fecharPerfil(): void {
    perfilAberto.value = false
  }

  return {
    visaoAtiva,
    adminAtivo,
    rotaPublica,
    usuarioEmail: computed(() => auth.usuarioEmail),
    eAdmin: computed(() => auth.eAdmin),
    eSudo: computed(() => auth.eSudo),
    eLeitura: computed(() => auth.eLeitura),
    perfilAberto,
    trocarVisao,
    abrirAdmin,
    abrirPerfil,
    fecharPerfil,
    sair,
  }
}
