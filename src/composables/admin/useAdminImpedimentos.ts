import { computed, onMounted, ref } from 'vue'
import {
  alternarImpedimento,
  carregarImpedimentos,
  excluirImpedimento,
  salvarImpedimento,
} from '@/services/admin'
import {
  formatarPeriodoImpedimento,
  paraDatetimeLocal,
  paraISODoDatetimeLocal,
  validarImpedimento,
} from '@/utils/impedimentos'
import { chaveLocal } from '@/utils/normalizacao'
import type { Impedimento } from '@/types/admin'

/**
 * Aba Impedimentos (Marco 8, fase 2 adiantada da especificação): bloqueio
 * de criação de eventos em um local por um período (ex.: obra, determinação
 * superior). O bloqueio é aplicado pelo banco ao gravar/editar o evento e na
 * promoção para AUTORIZADO; a carga histórica de CSV não é refeita.
 */
export function useAdminImpedimentos() {
  const impedimentos = ref<readonly Impedimento[]>([])
  const carregando = ref<boolean>(true)
  const erro = ref<string>('')
  const mensagem = ref<string>('')

  const endereco = ref<string>('')
  const motivo = ref<string>('')
  const inicio = ref<string>('')
  const fim = ref<string>('')
  const editandoId = ref<string | null>(null)
  const salvando = ref<boolean>(false)

  /** Prévia de como o local será reconhecido (mesma regra dos eventos). */
  const localDerivado = computed<string>(() =>
    endereco.value.trim().length === 0 ? '' : chaveLocal(endereco.value),
  )

  async function carregar(): Promise<void> {
    carregando.value = true
    erro.value = ''
    try {
      impedimentos.value = await carregarImpedimentos()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao carregar os impedimentos.'
    } finally {
      carregando.value = false
    }
  }

  function novo(): void {
    editandoId.value = null
    endereco.value = ''
    motivo.value = ''
    inicio.value = ''
    fim.value = ''
    erro.value = ''
    mensagem.value = ''
  }

  function editar(impedimento: Impedimento): void {
    editandoId.value = impedimento.id
    endereco.value = impedimento.enderecoBase
    motivo.value = impedimento.motivo
    inicio.value = paraDatetimeLocal(impedimento.inicio)
    fim.value = paraDatetimeLocal(impedimento.fim)
    erro.value = ''
    mensagem.value = ''
  }

  async function salvar(): Promise<void> {
    erro.value = ''
    mensagem.value = ''
    const erros = validarImpedimento({ endereco: endereco.value, motivo: motivo.value, inicio: inicio.value, fim: fim.value })
    if (erros.length > 0) {
      erro.value = erros.join(' ')
      return
    }
    const inicioISO = paraISODoDatetimeLocal(inicio.value)
    const fimISO = paraISODoDatetimeLocal(fim.value)
    if (inicioISO === null || fimISO === null) {
      erro.value = 'Datas inválidas.'
      return
    }
    salvando.value = true
    try {
      await salvarImpedimento({
        id: editandoId.value,
        enderecoBase: endereco.value,
        motivo: motivo.value,
        inicio: inicioISO,
        fim: fimISO,
        ativo: editandoId.value === null
          ? true
          : impedimentos.value.find((i) => i.id === editandoId.value)?.ativo ?? true,
      })
      mensagem.value = editandoId.value === null ? 'Impedimento cadastrado.' : 'Impedimento salvo.'
      novo()
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao salvar o impedimento.'
    } finally {
      salvando.value = false
    }
  }

  async function alternarAtivo(impedimento: Impedimento): Promise<void> {
    erro.value = ''
    mensagem.value = ''
    try {
      await alternarImpedimento(impedimento.id, !impedimento.ativo)
      mensagem.value = impedimento.ativo ? 'Impedimento desativado.' : 'Impedimento reativado.'
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao atualizar o impedimento.'
    }
  }

  async function excluir(impedimento: Impedimento): Promise<void> {
    erro.value = ''
    mensagem.value = ''
    try {
      await excluirImpedimento(impedimento.id)
      if (editandoId.value === impedimento.id) novo()
      mensagem.value = 'Impedimento excluído.'
      await carregar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao excluir o impedimento.'
    }
  }

  function formatarPeriodo(impedimento: Impedimento): string {
    return formatarPeriodoImpedimento(impedimento.inicio, impedimento.fim)
  }

  onMounted(carregar)

  return {
    impedimentos,
    carregando,
    erro,
    mensagem,
    endereco,
    motivo,
    inicio,
    fim,
    editandoId,
    salvando,
    localDerivado,
    carregar,
    novo,
    editar,
    salvar,
    alternarAtivo,
    excluir,
    formatarPeriodo,
  }
}
