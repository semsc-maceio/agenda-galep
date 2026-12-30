import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { supabase } from '@/services/supabase'
import type { PapelUsuario } from '@/types/usuario'
import {
  ehPapelAdministrador,
  ehPapelLeitura,
  ehPapelSudo,
  normalizarPapel,
  podeEscrever as papelPodeEscrever,
} from '@/utils/papeis'

/**
 * Estado de autenticação (seção 4): login por e-mail e senha, sem cadastro
 * aberto — as contas são criadas pelo administrador no Supabase Auth.
 */
export const useAuthStore = defineStore('auth', () => {
  const usuarioEmail = ref<string>('')
  const usuarioId = ref<string>('')
  const usuarioNomeCompleto = ref<string>('')
  const usuarioCpf = ref<string>('')
  const papel = ref<PapelUsuario | ''>('')
  const eAdmin = ref<boolean>(false)
  const eSudo = ref<boolean>(false)
  const eLeitura = ref<boolean>(false)
  const podeEscrever = computed<boolean>(() => papelPodeEscrever(papel.value))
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
    } catch {
      // Falha de rede na restauração: o login continua disponível; a próxima
      // chamada de inicializar() tenta novamente porque inicializado é false.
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
   * Um token descarta respostas antigas quando a sessão muda rapidamente.
   */
  let tokenSessao = 0

  async function aplicarSessao(usuario: { id: string; email?: string | null } | null): Promise<void> {
    const meuToken = ++tokenSessao

    if (usuario === null) {
      usuarioEmail.value = ''
      usuarioId.value = ''
      usuarioNomeCompleto.value = ''
      usuarioCpf.value = ''
      papel.value = ''
      eAdmin.value = false
      eSudo.value = false
      eLeitura.value = false
      return
    }

    let papelCarregado: PapelUsuario | '' = ''
    let nomeCompleto = ''
    let cpf = ''
    try {
      const { data, error } = await supabase
        .from('perfis')
        .select('papel, nome_completo, cpf')
        .eq('id', usuario.id)
        .maybeSingle()
      if (error === null) {
        const perfil = data as { papel: string; nome_completo: string; cpf: string } | null
        papelCarregado = perfil === null ? '' : normalizarPapel(perfil.papel)
        nomeCompleto = perfil?.nome_completo ?? ''
        cpf = perfil?.cpf ?? ''
      }
    } catch {
      // Sem detalhes no console: erro bruto do PostgREST não é exposto.
      papelCarregado = ''
    }

    // Resposta obsoleta: outra mudança de sessão começou depois desta.
    if (meuToken !== tokenSessao) return

    usuarioEmail.value = usuario.email ?? ''
    usuarioId.value = usuario.id
    usuarioNomeCompleto.value = nomeCompleto
    usuarioCpf.value = cpf
    papel.value = papelCarregado
    eAdmin.value = ehPapelAdministrador(papelCarregado)
    eSudo.value = ehPapelSudo(papelCarregado)
    eLeitura.value = ehPapelLeitura(papelCarregado)
  }

  /** Recarrega nome/CPF do próprio perfil após edição em "Meus dados". */
  async function recarregarPerfil(): Promise<void> {
    if (usuarioId.value.length === 0) return
    try {
      const { data, error } = await supabase
        .from('perfis')
        .select('nome_completo, cpf')
        .eq('id', usuarioId.value)
        .maybeSingle()
      if (error !== null) return
      const perfil = data as { nome_completo: string; cpf: string } | null
      usuarioNomeCompleto.value = perfil?.nome_completo ?? ''
      usuarioCpf.value = perfil?.cpf ?? ''
    } catch {
      // O perfil é atualizado de forma best-effort; o próximo login recarrega.
    }
  }

  return {
    usuarioEmail,
    usuarioId,
    usuarioNomeCompleto,
    usuarioCpf,
    papel,
    eAdmin,
    eSudo,
    eLeitura,
    podeEscrever,
    inicializar,
    autenticado,
    entrar,
    sair,
    recarregarPerfil,
  }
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
