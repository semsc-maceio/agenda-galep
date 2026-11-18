import { onMounted, ref } from 'vue'
import { carregarAbreviacoes, criarAbreviacao, excluirAbreviacao } from '@/services/admin'
import type { AbreviacaoLogradouro } from '@/types/admin'

/**
 * Aba Abreviações (seção 6.3): expansão de abreviações de logradouro
 * (AV → AVENIDA, R → RUA…) usada pela derivação de Local dos eventos.
 */
export function useAdminAbreviacoes() {
  const abreviacoes = ref<readonly AbreviacaoLogradouro[]>([])
  const carregando = ref<boolean>(true)
  const erro = ref<string>('')
  const mensagem = ref<string>('')

  const abreviacao = ref<string>('')
  const expandido = ref<string>('')
  const salvando = ref<boolean>(false)

  async function carregar(): Promise<void> {
    carregando.value = true
    erro.value = ''
    try {
      abreviacoes.value = await carregarAbreviacoes()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao carregar as abreviações.'
    } finally {
      carregando.value = false
    }
  }

  async function criar(): Promise<void> {
    salvando.value = true
    erro.value = ''
    mensagem.value = ''
    try {
      await criarAbreviacao(abreviacao.value, expandido.value)
      abreviacao.value = ''
      expandido.value = ''
      mensagem.value = 'Abreviação salva.'
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao salvar a abreviação.'
    } finally {
      salvando.value = false
    }
  }

  async function excluir(item: AbreviacaoLogradouro): Promise<void> {
    erro.value = ''
    mensagem.value = ''
    try {
      await excluirAbreviacao(item.abreviacao)
      mensagem.value = `Abreviação "${item.abreviacao}" excluída.`
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao excluir a abreviação.'
    }
  }

  onMounted(carregar)

  return {
    abreviacoes,
    carregando,
    erro,
    mensagem,
    abreviacao,
    expandido,
    salvando,
    carregar,
    criar,
    excluir,
  }
}
