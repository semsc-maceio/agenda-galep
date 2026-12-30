import { onMounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { atualizarDadosUsuario, atualizarPapelUsuario, carregarUsuarios } from '@/services/admin'
import type { PerfilAdmin } from '@/types/admin'
import { formatarCpf } from '@/utils/documentos'

/**
 * Aba Usuários: lista os perfis (via RLS só o ADMIN enxerga todos) e permite
 * alternar o papel EQUIPE/ADMIN, além de manter nome completo e CPF usados na
 * assinatura da declaração. O próprio usuário logado não pode ser rebaixado
 * nem promovido por esta tela — evita perder o acesso admin sem querer.
 */
export function useAdminUsuarios() {
  const auth = useAuthStore()

  const usuarios = ref<readonly PerfilAdmin[]>([])
  const carregando = ref<boolean>(true)
  const erro = ref<string>('')
  const mensagem = ref<string>('')
  const salvandoId = ref<string | null>(null)

  const editandoId = ref<string | null>(null)
  const editandoNome = ref<string>('')
  const editandoCpf = ref<string>('')
  const editandoIdentificador = ref<string>('')
  const salvandoDadosId = ref<string | null>(null)

  async function carregar(): Promise<void> {
    carregando.value = true
    erro.value = ''
    try {
      usuarios.value = await carregarUsuarios()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao carregar os usuários.'
    } finally {
      carregando.value = false
    }
  }

  function ehProprio(usuario: PerfilAdmin): boolean {
    return usuario.id === auth.usuarioId
  }

  function cpfFormatado(cpf: string): string {
    return cpf.length === 0 ? '—' : formatarCpf(cpf)
  }

  function iniciarEdicao(usuario: PerfilAdmin): void {
    erro.value = ''
    mensagem.value = ''
    editandoId.value = usuario.id
    editandoNome.value = usuario.nomeCompleto
    editandoCpf.value = usuario.cpf.length > 0 ? formatarCpf(usuario.cpf) : ''
    editandoIdentificador.value = usuario.identificadorDoc
  }

  function cancelarEdicao(): void {
    editandoId.value = null
    editandoNome.value = ''
    editandoCpf.value = ''
    editandoIdentificador.value = ''
  }

  async function salvarDados(usuario: PerfilAdmin): Promise<void> {
    salvandoDadosId.value = usuario.id
    erro.value = ''
    mensagem.value = ''
    try {
      await atualizarDadosUsuario(
        usuario.id,
        editandoNome.value,
        editandoCpf.value,
        usuario.papel === 'ADMIN' ? editandoIdentificador.value : '',
        usuario.papel === 'ADMIN',
      )
      if (ehProprio(usuario)) await auth.recarregarPerfil()
      mensagem.value = `Dados de ${usuario.email} salvos.`
      cancelarEdicao()
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao salvar os dados do usuário.'
    } finally {
      salvandoDadosId.value = null
    }
  }

  async function alternarPapel(usuario: PerfilAdmin): Promise<void> {
    if (ehProprio(usuario)) return
    salvandoId.value = usuario.id
    erro.value = ''
    mensagem.value = ''
    const destino = usuario.papel === 'ADMIN' ? 'EQUIPE' : 'ADMIN'
    try {
      await atualizarPapelUsuario(usuario.id, destino)
      mensagem.value =
        destino === 'ADMIN'
          ? `${usuario.email} agora é administrador.`
          : `${usuario.email} agora é da equipe.`
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao alterar o papel.'
    } finally {
      salvandoId.value = null
    }
  }

  onMounted(carregar)

  return {
    usuarios,
    carregando,
    erro,
    mensagem,
    salvandoId,
    editandoId,
    editandoNome,
    editandoCpf,
    editandoIdentificador,
    salvandoDadosId,
    carregar,
    ehProprio,
    cpfFormatado,
    iniciarEdicao,
    cancelarEdicao,
    salvarDados,
    alternarPapel,
  }
}
