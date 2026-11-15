import { computed, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue'
import type { Evento } from '@/types/evento'

/**
 * Orquestração dos modais de evento na TabelaView: novo evento, detalhe e
 * edição. A view só conhece este estado; a gravação acontece dentro dos
 * componentes de formulário/detalhe, que avisam aqui para fechar e recarregar.
 */

export type ModoEdicao = 'FECHADO' | 'FORMULARIO' | 'DETALHE'

export interface EdicaoEventosOpcoes {
  /** Chamado após salvar/excluir: invalida o cache e recarrega os dados. */
  readonly aoConcluir: () => void
}

export interface EdicaoEventosApi {
  readonly modo: Ref<ModoEdicao>
  readonly eventoAtivo: Ref<Evento | null>
  readonly formularioAberto: ComputedRef<boolean>
  readonly detalheAberto: ComputedRef<boolean>
  readonly mensagem: Ref<string>
  abrirNovo(): void
  abrirDetalhe(evento: Evento): void
  editar(): void
  fechar(): void
  aoSalvo(mensagem: string): void
  aoExcluido(mensagem: string): void
  limparMensagem(): void
}

const DURACAO_MENSAGEM_MS = 5000

export function useEdicaoEventos(opcoes: EdicaoEventosOpcoes): EdicaoEventosApi {
  const modo = ref<ModoEdicao>('FECHADO')
  const eventoAtivo = ref<Evento | null>(null)
  const mensagem = ref<string>('')
  let timerMensagem: ReturnType<typeof setTimeout> | undefined

  const formularioAberto = computed<boolean>(() => modo.value === 'FORMULARIO')
  const detalheAberto = computed<boolean>(() => modo.value === 'DETALHE')

  function mostrarMensagem(texto: string): void {
    if (timerMensagem !== undefined) clearTimeout(timerMensagem)
    mensagem.value = texto
    timerMensagem = setTimeout(() => {
      mensagem.value = ''
    }, DURACAO_MENSAGEM_MS)
  }

  function limparMensagem(): void {
    if (timerMensagem !== undefined) clearTimeout(timerMensagem)
    mensagem.value = ''
  }

  function abrirNovo(): void {
    eventoAtivo.value = null
    modo.value = 'FORMULARIO'
  }

  function abrirDetalhe(evento: Evento): void {
    eventoAtivo.value = evento
    modo.value = 'DETALHE'
  }

  function editar(): void {
    if (eventoAtivo.value !== null) modo.value = 'FORMULARIO'
  }

  function fechar(): void {
    modo.value = 'FECHADO'
    eventoAtivo.value = null
  }

  function aoSalvo(texto: string): void {
    fechar()
    mostrarMensagem(texto)
    opcoes.aoConcluir()
  }

  function aoExcluido(texto: string): void {
    fechar()
    mostrarMensagem(texto)
    opcoes.aoConcluir()
  }

  onScopeDispose(() => {
    if (timerMensagem !== undefined) clearTimeout(timerMensagem)
  })

  return {
    modo,
    eventoAtivo,
    formularioAberto,
    detalheAberto,
    mensagem,
    abrirNovo,
    abrirDetalhe,
    editar,
    fechar,
    aoSalvo,
    aoExcluido,
    limparMensagem,
  }
}
