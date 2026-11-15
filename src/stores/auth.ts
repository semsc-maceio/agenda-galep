import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '@/services/supabase'

/**
 * Estado de autenticação (seção 4): login por e-mail e senha, sem cadastro
 * aberto — as contas são criadas pelo administrador no Supabase Auth.
 */
export const useAuthStore = defineStore('auth', () => {
  const usuarioEmail = ref<string>('')
  const usuarioId = ref<string>('')
  const eAdmin = ref<boolean>(false)
  const inicializado = ref<boolean>(false)
  const inicializando = ref<boolean>(false)

  /** Assina mudanças de sessão e restaura a sessão persistida. Idempotente. */
  async function inicializar(): Promise<void> {
    if (inicializado.value || inicializando.value) return
    inicializando.value = true
    try {
      const { data } = await supabase.auth.getSession()
      // Aguarda a carga do papel: o guard de rota depende dele imediatamente.
      await aplicarSessao(data.session?.user ?? null)
      supabase.auth.onAuthStateChange((_evento, sessao) => {
        void aplicarSessao(sessao?.user ?? null)
      })
      inicializado.value = true
    } finally {
      inicializando.value = false
    }
  }

  /** true se há sessão ativa. */
  function autenticado(): boolean {
    return usuarioEmail.value.length > 0
  }

  async function entrar(email: string, senha: string): Promise<string | null> {
    const { error, data } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error !== null) return traduzErro(error.message)
    await aplicarSessao(data.user ?? null)
    return null
  }

  async function sair(): Promise<void> {
    await supabase.auth.signOut()
    await aplicarSessao(null)
  }

  /**
   * Aplica a sessão e carrega o papel do usuário de `public.perfis`
   * (mantido pelo administrador; a migração 0001 cria o perfil no cadastro).
   */
  async function aplicarSessao(usuario: { id: string; email?: string | null } | null): Promise<void> {
    usuarioEmail.value = usuario?.email ?? ''
    usuarioId.value = usuario?.id ?? ''
    eAdmin.value = false
    if (usuario === null) return
    const { data } = await supabase
      .from('perfis')
      .select('papel')
      .eq('id', usuario.id)
      .single()
    eAdmin.value = (data as { papel: string } | null)?.papel === 'ADMIN'
  }

  return { usuarioEmail, usuarioId, eAdmin, inicializar, autenticado, entrar, sair }
})

function traduzErro(mensagem: string): string {
  if (/invalid login credentials/iu.test(mensagem)) {
    return 'Usuário ou senha incorretos.'
  }
  if (/email not confirmed/iu.test(mensagem)) {
    return 'E-mail ainda não confirmado. Procure o administrador.'
  }
  if (/too many requests/iu.test(mensagem)) {
    return 'Muitas tentativas. Aguarde alguns minutos.'
  }
  return 'Não foi possível entrar. Tente novamente.'
}
