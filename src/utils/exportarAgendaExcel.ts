import type * as ExcelJS from 'exceljs'
import type { Evento } from '@/types/evento'
import type { IntervaloDatas } from '@/types/tempo'
import {
  COLUNAS_EXPORTACAO,
  CORES_EXPORTACAO,
  HIERARQUIA_SEMSC,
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

/**
 * Cabeçalho institucional (linhas 1–4), banner (5), período (6), colunas (7) e
 * dados a partir da 8. `printTitlesRow` repete o bloco 1:7 em toda folha.
 */
const PRIMEIRA_LINHA_INSTITUCIONAL = 1
const LINHA_BANNER = 5
const LINHA_PERIODO = 6
const LINHA_CABECALHO = 7
const PRIMEIRA_LINHA_DADOS = 8
const ULTIMA_LINHA_REPETIDA = LINHA_CABECALHO

/** Brasão em `public/`: asset local, sem requisição externa. */
const CAMINHO_BRASAO = 'brasao-maceio.png'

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

/**
 * O `exceljs` só aceita PNG/JPEG embutido. Lemos o brasão de `public/` e o
 * convertemos para data URL em memória; se o asset não estiver disponível
 * (ex.: testes em Node), a planilha é gerada sem o brasão em vez de falhar.
 */
async function carregarBrasaoBase64(): Promise<string | null> {
  if (typeof fetch !== 'function' || typeof FileReader === 'undefined') return null
  try {
    const resposta = await fetch(`${import.meta.env.BASE_URL}${CAMINHO_BRASAO}`)
    if (!resposta.ok) return null
    const imagem = await resposta.blob()
    return await new Promise<string>((resolver, rejeitar) => {
      const leitor = new FileReader()
      leitor.onload = () => {
        if (typeof leitor.result === 'string') resolver(leitor.result)
        else rejeitar(new Error('Brasão inválido'))
      }
      leitor.onerror = () => rejeitar(new Error('Falha ao ler o brasão'))
      leitor.readAsDataURL(imagem)
    })
  } catch {
    return null
  }
}

/** Faixa branca do cabeçalho institucional, com borda só no topo/rodapé. */
function estilizarLinhaInstitucional(
  celula: ExcelJS.Cell,
  negrito: boolean,
  primeira: boolean,
  ultima: boolean,
): void {
  celula.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: CORES_EXPORTACAO.branco },
  }
  celula.font = {
    name: 'Arial',
    size: 9,
    bold: negrito,
    color: { argb: CORES_EXPORTACAO.texto },
  }
  celula.alignment = { horizontal: 'center', vertical: 'middle', wrapText: false }
  const borda: Partial<ExcelJS.Borders> = {}
  if (primeira) borda.top = BORDA_FINA.top
  if (ultima) borda.bottom = BORDA_FINA.bottom
  celula.border = borda
}

export async function gerarPlanilhaAgenda(
  eventos: readonly Evento[],
  periodoSelecionado?: IntervaloDatas,
): Promise<PlanilhaGerada> {
  const ExcelJS = await carregarExcelJs()
  const linhas = montarLinhasExportacao(eventos)
  const brasao = await carregarBrasaoBase64()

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
      horizontalCentered: true,
      // Repete o cabeçalho da Prefeitura + banner + colunas em toda folha.
      printTitlesRow: `${PRIMEIRA_LINHA_INSTITUCIONAL}:${ULTIMA_LINHA_REPETIDA}`,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
    },
    views: [{ state: 'frozen', ySplit: LINHA_CABECALHO }],
  })

  // Cabeçalho institucional (linhas 1–4), centralizado; o brasão fica à
  // esquerda, na área das colunas A/B, para não sobrepor as siglas.
  HIERARQUIA_SEMSC.forEach((texto, indice) => {
    const numeroLinha = PRIMEIRA_LINHA_INSTITUCIONAL + indice
    planilha.mergeCells(numeroLinha, 1, numeroLinha, TOTAL_COLUNAS)
    const celula = planilha.getCell(numeroLinha, 1)
    celula.value = texto
    estilizarLinhaInstitucional(
      celula,
      indice === 0,
      indice === 0,
      indice === HIERARQUIA_SEMSC.length - 1,
    )
    planilha.getRow(numeroLinha).height = 17
  })

  if (brasao !== null) {
    const idBrasao = workbook.addImage({ base64: brasao, extension: 'png' })
    planilha.addImage(idBrasao, {
      tl: { col: 0.12, row: 0.1 },
      ext: { width: 58, height: 56 },
    })
  }

  // Banner "AGENDAMENTO DE EVENTOS" (linha 5) e período (linha 6).
  planilha.mergeCells(LINHA_BANNER, 1, LINHA_BANNER, TOTAL_COLUNAS)
  planilha.mergeCells(LINHA_PERIODO, 1, LINHA_PERIODO, TOTAL_COLUNAS)

  const titulo = planilha.getCell(LINHA_BANNER, 1)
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

  const subtitulo = planilha.getCell(LINHA_PERIODO, 1)
  subtitulo.value = periodoDosEventos(eventos, periodoSelecionado)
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

  planilha.getRow(LINHA_BANNER).height = 28
  planilha.getRow(LINHA_PERIODO).height = 22

  // Cabeçalho das 13 colunas (linha 7).
  const cabecalho = planilha.getRow(LINHA_CABECALHO)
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

  // Linhas de dados a partir da linha 8, já em ordem cronológica.
  linhas.forEach((linha, posicao) => {
    const numeroLinha = posicao + PRIMEIRA_LINHA_DADOS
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
    nomeArquivo: nomeArquivoPlanilha(eventos, periodoSelecionado),
    conteudo: new Uint8Array(buffer as ArrayBuffer),
  }
}
