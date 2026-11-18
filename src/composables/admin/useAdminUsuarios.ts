import { onMounted, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { atualizarPapelUsuario, carregarUsuarios } from '@/services/admin'
import type { PerfilAdmin } from '@/types/admin'

/**
 * Aba Usuários: lista os perfis (via RLS só o ADMIN enxerga todos) e permite
 * alternar o papel EQUIPE/ADMIN. O próprio usuário logado não pode ser
 * rebaixado nem promovido por esta tela — evita perder o acesso admin sem
 * querer; para alterar o próprio papel, use o Supabase.
 */
export function useAdminUsuarios() {
  const auth = useAuthStore()

  const usuarios = ref<readonly PerfilAdmin[]>([])
  const carregando = ref<boolean>(true)
  const erro = ref<string>('')
  const mensagem = ref<string>('')
  const salvandoId = ref<string | null>(null)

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
    carregar,
    ehProprio,
    alternarPapel,
  }
}
