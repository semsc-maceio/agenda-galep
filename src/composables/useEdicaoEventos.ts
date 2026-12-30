import { computed, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import type { Evento } from '@/types/evento'
import type { DataISO } from '@/types/tempo'

/**
 * Orquestração dos modais de evento na TabelaView: novo evento, detalhe e
 * edição. A view só conhece este estado; a gravação acontece dentro dos
 * componentes de formulário/detalhe, que avisam aqui para fechar e recarregar.
 */

export type ModoEdicao = 'FECHADO' | 'FORMULARIO' | 'DETALHE'

/** Mês de destino oferecido na notificação "Ir para o mês" (RF-2.3). */
export interface DestinoMensagem {
  readonly ano: number
  readonly mes: number
}

export function destinoDaDataEvento(
  data: DataISO | undefined,
  anoAtual: number,
  mesAtual: number,
): DestinoMensagem | null {
  if (data === undefined) return null
  const [anoTexto, mesTexto] = data.split('-')
  const ano = Number(anoTexto)
  const mes = Number(mesTexto)
  if (!Number.isInteger(ano) || !Number.isInteger(mes) || mes < 1 || mes > 12) return null
  if (ano === anoAtual && mes === mesAtual) return null
  return { ano, mes }
}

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
  readonly destino: Ref<DestinoMensagem | null>
  abrirNovo(): void
  abrirDetalhe(evento: Evento): void
  editar(): void
  fechar(): void
  aoSalvo(mensagem: string, destino?: DestinoMensagem | null): void
  aoExcluido(mensagem: string): void
  notificar(texto: string, destino?: DestinoMensagem | null): void
  limparMensagem(): void
}

const DURACAO_MENSAGEM_MS = 5000

export function useEdicaoEventos(opcoes: EdicaoEventosOpcoes): EdicaoEventosApi {
  const auth = useAuthStore()
  const modo = ref<ModoEdicao>('FECHADO')
  const eventoAtivo = ref<Evento | null>(null)
  const mensagem = ref<string>('')
  const destino = ref<DestinoMensagem | null>(null)
  let timerMensagem: ReturnType<typeof setTimeout> | undefined

  const formularioAberto = computed<boolean>(() => modo.value === 'FORMULARIO')
  const detalheAberto = computed<boolean>(() => modo.value === 'DETALHE')

  function notificar(texto: string, novoDestino: DestinoMensagem | null = null): void {
    if (timerMensagem !== undefined) clearTimeout(timerMensagem)
    mensagem.value = texto
    destino.value = novoDestino
    timerMensagem = setTimeout(() => {
      mensagem.value = ''
      destino.value = null
    }, DURACAO_MENSAGEM_MS)
  }

  function limparMensagem(): void {
    if (timerMensagem !== undefined) clearTimeout(timerMensagem)
    mensagem.value = ''
    destino.value = null
  }

  function abrirNovo(): void {
    if (!auth.podeEscrever) return
    eventoAtivo.value = null
    modo.value = 'FORMULARIO'
  }

  function abrirDetalhe(evento: Evento): void {
    eventoAtivo.value = evento
    modo.value = 'DETALHE'
  }

  function editar(): void {
    if (!auth.podeEscrever) return
    if (eventoAtivo.value !== null) modo.value = 'FORMULARIO'
  }

  function fechar(): void {
    modo.value = 'FECHADO'
    eventoAtivo.value = null
  }

  function aoSalvo(texto: string, novoDestino: DestinoMensagem | null = null): void {
    fechar()
    notificar(texto, novoDestino)
    opcoes.aoConcluir()
  }

  function aoExcluido(texto: string): void {
    fechar()
    notificar(texto)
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
    destino,
    abrirNovo,
    abrirDetalhe,
    editar,
    fechar,
    aoSalvo,
    aoExcluido,
    notificar,
    limparMensagem,
  }
}
