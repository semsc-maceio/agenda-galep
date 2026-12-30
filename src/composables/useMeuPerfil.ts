import { computed, ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { salvarMeuPerfil } from '@/services/perfil'
import { formatarCpf } from '@/utils/documentos'

export interface MeuPerfilModalEmits {
  (e: 'fechar'): void
}

/** Modal "Meus dados": nome completo e CPF usados na assinatura da declaração. */
export function useMeuPerfil(emit: MeuPerfilModalEmits) {
  const auth = useAuthStore()
  const nomeCompleto = ref<string>(auth.usuarioNomeCompleto)
  const cpf = ref<string>(auth.usuarioCpf.length > 0 ? formatarCpf(auth.usuarioCpf) : '')
  const salvando = ref<boolean>(false)
  const erro = ref<string>('')
  const mensagem = ref<string>('')
  const podeEscrever = computed<boolean>(() => auth.podeEscrever)

  async function salvar(): Promise<void> {
    if (!podeEscrever.value) {
      erro.value = 'Perfil de leitura não pode alterar os dados pessoais.'
      mensagem.value = ''
      return
    }
    if (salvando.value) return
    salvando.value = true
    erro.value = ''
    mensagem.value = ''
    try {
      await salvarMeuPerfil({ nomeCompleto: nomeCompleto.value, cpf: cpf.value })
      await auth.recarregarPerfil()
      nomeCompleto.value = auth.usuarioNomeCompleto
      cpf.value = auth.usuarioCpf.length > 0 ? formatarCpf(auth.usuarioCpf) : ''
      mensagem.value = 'Dados salvos. A declaração usará este nome e CPF.'
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Não foi possível salvar os dados do perfil.'
    } finally {
      salvando.value = false
    }
  }

  function fechar(): void {
    emit('fechar')
  }

  return {
    nomeCompleto,
    cpf,
    salvando,
    erro,
    mensagem,
    podeEscrever,
    salvar,
    fechar,
  }
}
