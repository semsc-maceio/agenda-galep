import { onMounted, ref } from 'vue'
import { carregarNaturezas, criarNatureza } from '@/services/importacao-db'
import { atualizarNatureza } from '@/services/admin'
import type { Natureza } from '@/types/catalogo'

/**
 * Aba Naturezas da área administrativa: criar, renomear e ativar/inativar.
 * A situação (ATIVA/INATIVA) é um marcador do catálogo definido na spec
 * (seção 6.2); eventos já gravados mantêm a natureza vinculada.
 */
export function useAdminNaturezas() {
  const naturezas = ref<readonly Natureza[]>([])
  const carregando = ref<boolean>(true)
  const erro = ref<string>('')
  const mensagem = ref<string>('')
  const novoNome = ref<string>('')
  const salvando = ref<boolean>(false)
  const editandoId = ref<string | null>(null)
  const editandoNome = ref<string>('')

  async function carregar(): Promise<void> {
    carregando.value = true
    erro.value = ''
    try {
      naturezas.value = [...(await carregarNaturezas())].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao carregar as naturezas.'
    } finally {
      carregando.value = false
    }
  }

  async function criar(): Promise<void> {
    salvando.value = true
    erro.value = ''
    mensagem.value = ''
    try {
      await criarNatureza(novoNome.value)
      novoNome.value = ''
      mensagem.value = 'Natureza criada.'
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao criar a natureza.'
    } finally {
      salvando.value = false
    }
  }

  function iniciarRenomear(natureza: Natureza): void {
    editandoId.value = natureza.id
    editandoNome.value = natureza.nome
    erro.value = ''
  }

  function cancelarRenomear(): void {
    editandoId.value = null
    editandoNome.value = ''
  }

  async function salvarRenomear(id: string): Promise<void> {
    erro.value = ''
    try {
      await atualizarNatureza(id, { nome: editandoNome.value })
      editandoId.value = null
      editandoNome.value = ''
      mensagem.value = 'Natureza renomeada.'
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao renomear a natureza.'
    }
  }

  async function alternarSituacao(natureza: Natureza): Promise<void> {
    erro.value = ''
    mensagem.value = ''
    const destino = natureza.situacao === 'ATIVA' ? 'INATIVA' : 'ATIVA'
    try {
      await atualizarNatureza(natureza.id, { situacao: destino })
      mensagem.value = destino === 'ATIVA' ? `"${natureza.nome}" reativada.` : `"${natureza.nome}" inativada.`
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao alterar a situação.'
    }
  }

  onMounted(carregar)

  return {
    naturezas,
    carregando,
    erro,
    mensagem,
    novoNome,
    salvando,
    editandoId,
    editandoNome,
    carregar,
    criar,
    iniciarRenomear,
    cancelarRenomear,
    salvarRenomear,
    alternarSituacao,
  }
}
