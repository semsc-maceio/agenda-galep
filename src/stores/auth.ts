import { defineStore } from 'pinia'
import { ref } from 'vue'
import { supabase } from '@/services/supabase'

/**
 * Estado de autenticação (seção 4): login por e-mail e senha, sem cadastro
 * aberto — as contas são criadas pelo administrador no Supabase Auth.
 */
export const useAuthStore = defineStore('auth', () => {
  const usuarioEmail = ref<string>('')
  const eAdmin = ref<boolean>(false)
  const inicializado = ref<boolean>(false)
  const inicializando = ref<boolean>(false)

  /** Assina mudanças de sessão e restaura a sessão persistida. Idempotente. */
  async function inicializar(): Promise<void> {
    if (inicializado.value || inicializando.value) return
    inicializando.value = true
    try {
      const { data } = await supabase.auth.getSession()
      aplicarSessao(data.session?.user?.email ?? null)
      supabase.auth.onAuthStateChange((_evento, sessao) => {
        aplicarSessao(sessao?.user?.email ?? null)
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
    aplicarSessao(data.user?.email ?? null)
    return null
  }

  async function sair(): Promise<void> {
    await supabase.auth.signOut()
    aplicarSessao(null)
  }

  function aplicarSessao(email: string | null): void {
    usuarioEmail.value = email ?? ''
    // O papel vem dos metadados do usuário, mantidos pelo administrador.
    eAdmin.value = false
  }

  return { usuarioEmail, eAdmin, inicializar, autenticado, entrar, sair }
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
