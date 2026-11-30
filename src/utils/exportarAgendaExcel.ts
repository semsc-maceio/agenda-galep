import type * as ExcelJS from 'exceljs'
import type { Evento } from '@/types/evento'
import {
  COLUNAS_EXPORTACAO,
  CORES_EXPORTACAO,
  corDaNatureza,
  corDoStatus,
  montarLinhasExportacao,
  nomeArquivoPlanilha,
  periodoDosEventos,
  type LinhaExportacao,
} from './agenda-exportacao'

/**
 * Planilha oficial da SEMSC (13 colunas, A4 paisagem). O `exceljs` é importado
 * dinamicamente dentro da função para que a biblioteca só desça no clique de
 * "Exportar" — o chunk inicial da TabelaView permanece leve.
 */

export interface PlanilhaGerada {
  readonly nomeArquivo: string
  readonly conteudo: Uint8Array
}

const TOTAL_COLUNAS = COLUNAS_EXPORTACAO.length
const LARGURAS_BASE = [16, 13, 34, 26, 42, 18, 16, 20, 20, 16, 16, 18, 15] as const
const LARGURAS_MAXIMAS = [18, 15, 52, 32, 58, 24, 20, 26, 24, 20, 18, 22, 17] as const
const COLUNAS_COM_QUEBRA = new Set([2, 3, 4, 5, 7, 8, 11, 12])

const BORDA_FINA = {
  top: { style: 'thin' as const, color: { argb: CORES_EXPORTACAO.borda } },
  left: { style: 'thin' as const, color: { argb: CORES_EXPORTACAO.borda } },
  bottom: { style: 'thin' as const, color: { argb: CORES_EXPORTACAO.borda } },
  right: { style: 'thin' as const, color: { argb: CORES_EXPORTACAO.borda } },
}

function valoresDaLinha(linha: LinhaExportacao): readonly string[] {
  return [
    linha.numeroProcesso,
    linha.solicitacao,
    linha.nomeEvento,
    linha.responsavel,
    linha.endereco,
    linha.bairro,
    linha.montagem,
    linha.data,
    linha.horario,
    linha.desmontagem,
    linha.publico,
    linha.natureza,
    linha.status,
  ]
}

/** Largura em caracteres: parte da base e cresce até o teto da coluna. */
function larguraDaColuna(indice: number, linhas: readonly LinhaExportacao[]): number {
  const base = LARGURAS_BASE[indice] ?? 16
  const maxima = LARGURAS_MAXIMAS[indice] ?? base
  const maiorTexto = linhas.reduce((maior, linha) => {
    const texto = valoresDaLinha(linha)[indice] ?? ''
    return Math.max(maior, texto.length)
  }, 0)
  return Math.min(maxima, Math.max(base, Math.ceil(maiorTexto * 0.92) + 2))
}

/** Altura estimada considerando a quebra de linha na largura real da coluna. */
function alturaDaLinha(indice: number, linha: LinhaExportacao, larguraColuna: number): number {
  const texto = valoresDaLinha(linha)[indice] ?? ''
  if (!COLUNAS_COM_QUEBRA.has(indice) || texto.length === 0) return 18
  const largura = Math.max(8, larguraColuna - 2)
  const numeroDeLinhas = Math.max(1, Math.ceil(texto.length / largura))
  return Math.max(18, Math.min(120, numeroDeLinhas * 12 + 6))
}

function estilizarCabecalho(celula: ExcelJS.Cell): void {
  celula.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: CORES_EXPORTACAO.cabecalho },
  }
  celula.font = { name: 'Arial', size: 9, bold: true, color: { argb: CORES_EXPORTACAO.branco } }
  celula.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
  celula.border = BORDA_FINA
}

/**
 * `exceljs` é CommonJS/UMD: o Vite entrega os nomes no namespace, o Node os
 * agrupa em `default`. O fallback mantém geração e testes com o mesmo código.
 */
async function carregarExcelJs() {
  const modulo = await import('exceljs')
  const comDefault = modulo as unknown as typeof modulo & { default?: typeof modulo }
  const biblioteca: typeof modulo = comDefault.default ?? modulo
  return biblioteca
}

export async function gerarPlanilhaAgenda(eventos: readonly Evento[]): Promise<PlanilhaGerada> {
  const ExcelJS = await carregarExcelJs()
  const linhas = montarLinhasExportacao(eventos)

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Agenda de Eventos SEMSC'
  workbook.created = new Date()

  const planilha = workbook.addWorksheet('Agenda', {
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
    views: [{ state: 'frozen', ySplit: 3 }],
  })

  // Banner institucional (linha 1) e período (linha 2).
  planilha.mergeCells(1, 1, 1, TOTAL_COLUNAS)
  planilha.mergeCells(2, 1, 2, TOTAL_COLUNAS)

  const titulo = planilha.getCell('A1')
  titulo.value = 'AGENDAMENTO DE EVENTOS'
  titulo.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: CORES_EXPORTACAO.banner },
  }
  titulo.font = {
    name: 'Arial',
    size: 16,
    bold: true,
    color: { argb: CORES_EXPORTACAO.branco },
  }
  titulo.alignment = { horizontal: 'center', vertical: 'middle' }

  const subtitulo = planilha.getCell('A2')
  subtitulo.value = periodoDosEventos(eventos)
  subtitulo.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: CORES_EXPORTACAO.subBanner },
  }
  subtitulo.font = {
    name: 'Arial',
    size: 12,
    bold: true,
    color: { argb: CORES_EXPORTACAO.branco },
  }
  subtitulo.alignment = { horizontal: 'center', vertical: 'middle' }

  planilha.getRow(1).height = 28
  planilha.getRow(2).height = 22

  // Cabeçalho das 13 colunas (linha 3).
  const cabecalho = planilha.getRow(3)
  COLUNAS_EXPORTACAO.forEach((rotulo, indice) => {
    const celula = cabecalho.getCell(indice + 1)
    celula.value = rotulo
    estilizarCabecalho(celula)
  })
  cabecalho.height = 32

  const larguras = Array.from({ length: TOTAL_COLUNAS }, (_, indice) =>
    larguraDaColuna(indice, linhas),
  )
  for (let indice = 0; indice < TOTAL_COLUNAS; indice += 1) {
    planilha.getColumn(indice + 1).width = larguras[indice] ?? 16
  }

  // Linhas de dados a partir da linha 4, já em ordem cronológica.
  linhas.forEach((linha, posicao) => {
    const numeroLinha = posicao + 4
    const valores = valoresDaLinha(linha)
    const linhaPlanilha = planilha.getRow(numeroLinha)

    valores.forEach((valor, indice) => {
      const celula = linhaPlanilha.getCell(indice + 1)
      celula.value = valor
      celula.font = {
        name: 'Arial',
        size: 9,
        bold: indice === 7,
        color: { argb: CORES_EXPORTACAO.texto },
      }
      celula.alignment = {
        vertical: 'middle',
        horizontal: indice === 7 ? 'center' : 'left',
        wrapText: COLUNAS_COM_QUEBRA.has(indice),
      }
      celula.border = BORDA_FINA
    })

    // DATA em amarelo sólido (padrão oficial da Secretaria).
    const celulaData = linhaPlanilha.getCell(8)
    celulaData.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: CORES_EXPORTACAO.data },
    }

    // NATUREZA e STATUS com os selos do sistema.
    const corNatureza = corDaNatureza(linha.natureza)
    const celulaNatureza = linhaPlanilha.getCell(12)
    celulaNatureza.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: corNatureza.fundo },
    }
    celulaNatureza.font = {
      name: 'Arial',
      size: 9,
      bold: true,
      color: { argb: corNatureza.texto },
    }

    const corStatus = corDoStatus(linha.statusChave)
    const celulaStatus = linhaPlanilha.getCell(13)
    celulaStatus.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: corStatus.fundo },
    }
    celulaStatus.font = {
      name: 'Arial',
      size: 9,
      bold: true,
      color: { argb: corStatus.texto },
    }

    linhaPlanilha.height = Math.max(
      ...valores.map((_, indice) => alturaDaLinha(indice, linha, larguras[indice] ?? 16)),
    )
  })

  const buffer = await workbook.xlsx.writeBuffer()
  return {
    nomeArquivo: nomeArquivoPlanilha(eventos),
    conteudo: new Uint8Array(buffer as ArrayBuffer),
  }
}
