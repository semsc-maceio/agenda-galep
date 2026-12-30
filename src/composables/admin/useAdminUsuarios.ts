import { onMounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { atualizarDadosUsuario, atualizarPapelUsuario, carregarUsuarios } from '@/services/admin'
import type { PerfilAdmin } from '@/types/admin'
import type { PapelAtribuivel, PapelUsuario } from '@/types/usuario'
import { formatarCpf } from '@/utils/documentos'
import {
  ehPapelAdministrador,
  papelExibicao,
  podeAlterarPapel as podeAlterarPapelUsuario,
  rotuloPapel,
} from '@/utils/papeis'

/**
 * Aba Usuários: lista os perfis pela RPC `listar_usuarios_admin()` (que
 * mascara SUDO como ADMIN para não-SUDO) e permite manter nome completo, CPF e
 * identificador de documentos. A troca de papel EQUIPE/ADMIN/LEITURA é
 * exclusiva do SUDO; ADMIN não promove nem rebaixa administradores. O próprio
 * usuário logado não pode ser alterado por esta tela.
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

  function papelExibido(usuario: PerfilAdmin): PapelUsuario {
    return papelExibicao(usuario.papel, auth.eSudo)
  }

  function rotuloPapelUsuario(usuario: PerfilAdmin): string {
    return rotuloPapel(papelExibido(usuario))
  }

  function ehAdministrador(usuario: PerfilAdmin): boolean {
    return ehPapelAdministrador(usuario.papel)
  }

  function podeAlterarPapel(usuario: PerfilAdmin): boolean {
    return !ehProprio(usuario) && podeAlterarPapelUsuario(auth.papel, usuario.papel)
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
        ehAdministrador(usuario) ? editandoIdentificador.value : '',
        ehAdministrador(usuario),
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

  async function alterarPapel(usuario: PerfilAdmin, destino: PapelAtribuivel): Promise<void> {
    if (!podeAlterarPapel(usuario) || papelExibido(usuario) === destino) return
    salvandoId.value = usuario.id
    erro.value = ''
    mensagem.value = ''
    try {
      await atualizarPapelUsuario(usuario.id, destino)
      mensagem.value = `${usuario.email} agora é ${rotuloPapel(destino).toLowerCase()}.`
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao alterar o papel.'
    } finally {
      salvandoId.value = null
    }
  }

  function aoMudarPapel(usuario: PerfilAdmin, evento: Event): void {
    const valor = (evento.target as HTMLSelectElement | null)?.value
    if (valor !== 'EQUIPE' && valor !== 'ADMIN' && valor !== 'LEITURA') return
    void alterarPapel(usuario, valor)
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
    ehAdministrador,
    papelExibido,
    rotuloPapelUsuario,
    podeAlterarPapel,
    cpfFormatado,
    iniciarEdicao,
    cancelarEdicao,
    salvarDados,
    alterarPapel,
    aoMudarPapel,
  }
}
