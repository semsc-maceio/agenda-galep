import { onMounted, ref } from 'vue'
import { carregarExcecoes, criarExcecao, excluirExcecao } from '@/services/admin'
import type { ExcecaoLocal } from '@/types/catalogo'

/**
 * Aba Exceções de local (seção 6.2/6.3): grafias de endereço que a
 * normalização não une (ex.: "R DR JOAO" → "RUA DOUTOR JOAO"). Só se usa
 * quando a derivação automática falha; chave sem acentos, em caixa alta.
 */
export function useAdminExcecoes() {
  const excecoes = ref<readonly ExcecaoLocal[]>([])
  const carregando = ref<boolean>(true)
  const erro = ref<string>('')
  const mensagem = ref<string>('')

  const origem = ref<string>('')
  const destino = ref<string>('')
  const salvando = ref<boolean>(false)

  async function carregar(): Promise<void> {
    carregando.value = true
    erro.value = ''
    try {
      excecoes.value = await carregarExcecoes()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao carregar as exceções.'
    } finally {
      carregando.value = false
    }
  }

  async function criar(): Promise<void> {
    salvando.value = true
    erro.value = ''
    mensagem.value = ''
    try {
      await criarExcecao(origem.value, destino.value)
      origem.value = ''
      destino.value = ''
      mensagem.value = 'Exceção cadastrada.'
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao criar a exceção.'
    } finally {
      salvando.value = false
    }
  }

  async function excluir(excecao: ExcecaoLocal): Promise<void> {
    erro.value = ''
    mensagem.value = ''
    try {
      await excluirExcecao(excecao.id)
      mensagem.value = `Exceção "${excecao.chaveOrigem}" excluída.`
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao excluir a exceção.'
    }
  }

  onMounted(carregar)

  return {
    excecoes,
    carregando,
    erro,
    mensagem,
    origem,
    destino,
    salvando,
    carregar,
    criar,
    excluir,
  }
}
