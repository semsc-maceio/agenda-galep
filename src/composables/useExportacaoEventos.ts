import { nextTick, ref, shallowRef, type Ref } from 'vue'
import { registrarExportacaoAgenda, type FormatoExportacao } from '@/services/auditoria'
import { carregarEventosDoPeriodo, type PeriodoEventos } from '@/services/eventos'
import { useAuthStore } from '@/stores/auth'
import type { Evento } from '@/types/evento'
import type { IntervaloDatas } from '@/types/tempo'
import { resumoTextoAgenda } from '@/utils/agenda-exportacao'
import type { SelecaoEventosApi } from './useSelecaoEventos'

/**
 * Painel de exportação da agenda: planilha institucional (ExcelJS sob demanda),
 * impressão/PDF em A4 paisagem e resumo para despacho. O log de auditoria é
 * disparado antes de liberar o arquivo e nunca bloqueia a geração.
 */

export interface ExportacaoEventosOpcoes {
  readonly selecao: SelecaoEventosApi
}

export interface ExportacaoEventosApi {
  readonly painelAberto: Ref<boolean>
  readonly gerando: Ref<boolean>
  readonly mensagem: Ref<string>
  readonly mensagemErro: Ref<boolean>
  readonly imprimindo: Ref<boolean>
  readonly eventosImpressao: Readonly<Ref<readonly Evento[]>>
  readonly periodoImpressao: Readonly<Ref<IntervaloDatas | null>>
  abrirPainel(): void
  fecharPainel(): void
  exportar(formato: FormatoExportacao, periodo?: PeriodoEventos): Promise<void>
}

const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

function baixarArquivo(conteudo: Uint8Array, nomeArquivo: string): void {
  const blob = new Blob([conteudo], { type: MIME_XLSX })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nomeArquivo
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const ESPERA_MAXIMA_IMAGENS = 1500

/** Espera o brasão carregar para não imprimir o cabeçalho sem ele. */
function aguardarImagem(imagem: HTMLImageElement): Promise<void> {
  if (imagem.complete) return Promise.resolve()
  return new Promise<void>((resolver) => {
    const concluir = (): void => {
      imagem.removeEventListener('load', concluir)
      imagem.removeEventListener('error', concluir)
      resolver()
    }
    imagem.addEventListener('load', concluir)
    imagem.addEventListener('error', concluir)
    window.setTimeout(concluir, ESPERA_MAXIMA_IMAGENS)
  })
}

async function aguardarImagensDaImpressao(): Promise<void> {
  const imagens = Array.from(
    document.querySelectorAll<HTMLImageElement>('.impressao-oficial img'),
  )
  await Promise.all(imagens.map(aguardarImagem))
}

async function copiarTexto(texto: string): Promise<void> {
  if (navigator.clipboard !== undefined) {
    await navigator.clipboard.writeText(texto)
    return
  }
  const area = document.createElement('textarea')
  area.value = texto
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  document.execCommand('copy')
  area.remove()
}

export function useExportacaoEventos(
  opcoes: ExportacaoEventosOpcoes,
): ExportacaoEventosApi {
  const auth = useAuthStore()
  const painelAberto = ref<boolean>(false)
  const gerando = ref<boolean>(false)
  const mensagem = ref<string>('')
  const mensagemErro = ref<boolean>(false)
  const imprimindo = ref<boolean>(false)
  const eventosImpressao = shallowRef<readonly Evento[]>([])
  const periodoImpressao = shallowRef<IntervaloDatas | null>(null)

  function abrirPainel(): void {
    if (!auth.podeEscrever) {
      painelAberto.value = false
      mensagem.value = 'Perfil de leitura não pode exportar a agenda.'
      mensagemErro.value = true
      return
    }
    mensagem.value = ''
    mensagemErro.value = false
    painelAberto.value = true
  }

  function fecharPainel(): void {
    painelAberto.value = false
    eventosImpressao.value = []
    periodoImpressao.value = null
    imprimindo.value = false
  }

  async function imprimir(
    eventos: readonly Evento[],
    periodo?: IntervaloDatas,
  ): Promise<void> {
    eventosImpressao.value = eventos
    periodoImpressao.value = periodo ?? null
    imprimindo.value = true
    await nextTick()
    await aguardarImagensDaImpressao()
    document.body.classList.add('imprimindo')
    try {
      window.print()
    } finally {
      document.body.classList.remove('imprimindo')
      imprimindo.value = false
      eventosImpressao.value = []
      periodoImpressao.value = null
    }
  }

  async function exportar(formato: FormatoExportacao, periodo?: PeriodoEventos): Promise<void> {
    if (!auth.podeEscrever) {
      mensagem.value = 'Perfil de leitura não pode exportar a agenda.'
      mensagemErro.value = true
      return
    }
    if (gerando.value) return
    mensagem.value = ''
    mensagemErro.value = false
    gerando.value = true
    try {
      if (periodo !== undefined && periodo.inicio > periodo.fim) {
        mensagem.value = 'A data inicial deve ser anterior ou igual à data final.'
        mensagemErro.value = true
        return
      }

      const eventos =
        periodo === undefined
          ? await opcoes.selecao.obterSelecionados()
          : await carregarEventosDoPeriodo(periodo.inicio, periodo.fim)
      if (eventos.length === 0) {
        mensagem.value =
          periodo === undefined
            ? 'Selecione ao menos um evento para exportar.'
            : 'Nenhum evento encontrado no período informado.'
        mensagemErro.value = true
        return
      }

      registrarExportacaoAgenda(
        eventos.map((evento) => evento.id),
        auth.usuarioId,
        formato,
      )

      if (formato === 'XLSX') {
        // O módulo (e o exceljs dentro dele) só entra no bundle neste clique.
        const { gerarPlanilhaAgenda } = await import('@/utils/exportarAgendaExcel')
        const planilha = await gerarPlanilhaAgenda(eventos, periodo)
        baixarArquivo(planilha.conteudo, planilha.nomeArquivo)
        mensagem.value = `Planilha gerada com ${eventos.length} ${eventos.length === 1 ? 'evento' : 'eventos'}.`
      } else if (formato === 'PDF') {
        await imprimir(eventos, periodo)
        mensagem.value = `Visualização em A4 paisagem pronta para ${eventos.length} ${eventos.length === 1 ? 'evento' : 'eventos'}.`
      } else {
        await copiarTexto(resumoTextoAgenda(eventos, periodo))
        mensagem.value = `Resumo copiado com ${eventos.length} ${eventos.length === 1 ? 'evento' : 'eventos'}.`
      }
    } catch (e) {
      mensagem.value =
        e instanceof Error && e.message.length > 0
          ? e.message
          : 'Não foi possível gerar a exportação. Tente novamente.'
      mensagemErro.value = true
    } finally {
      gerando.value = false
    }
  }

  return {
    painelAberto,
    gerando,
    mensagem,
    mensagemErro,
    imprimindo,
    eventosImpressao,
    periodoImpressao,
    abrirPainel,
    fecharPainel,
    exportar,
  }
}
