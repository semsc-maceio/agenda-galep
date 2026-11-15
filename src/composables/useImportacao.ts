import { computed, ref } from 'vue'
import { decodificarCsv, detectarSeparador, parseCsv } from '@/utils/csv'
import { chaveComparacao } from '@/utils/normalizacao'
import {
  mapearCabecalho,
  validarLinhas,
  type CampoCsv,
  type CatalogosImportacao,
  type ErroLinhaImportacao,
  type ResultadoValidacao,
} from '@/services/importacao'
import { adicionarApelidoBairro, carregarBairros, carregarNaturezas, criarNatureza, gravarEmLotes, processosExistentes, registrarImportacao } from '@/services/importacao-db'
import { useCacheEventosStore } from '@/stores/cacheEventos'
import type { Bairro, Natureza } from '@/types/catalogo'

/**
 * Fluxo completo da Feature 0 (RF-0.1 a RF-0.8): arquivo → mapeamento →
 * prévia (com resolução de valores desconhecidos) → gravação em lotes →
 * resultado com CSV de rejeitadas. Nada é gravado antes da confirmação.
 */

const LIMITE_BYTES = 25 * 1024 * 1024
const LIMITE_LINHAS = 50_000

export type EtapaImportacao = 'ARQUIVO' | 'PREVIA' | 'GRAVANDO' | 'RESULTADO'

/** Decisão do administrador para uma natureza desconhecida (RF-0.4). */
export type DecisaoNatureza =
  | { readonly tipo: 'EXISTENTE'; readonly id: string }
  | { readonly tipo: 'NOVA' }
  | { readonly tipo: 'IGNORAR' }

/** Decisão para um bairro desconhecido: associar (salvando apelido) ou manter. */
export type DecisaoBairro =
  | { readonly tipo: 'EXISTENTE'; readonly id: string }
  | { readonly tipo: 'DESCONHECER' }

export interface RejeitadaGravacao {
  readonly linha: number
  readonly motivo: string
}

export interface ResultadoFluxo {
  readonly importadas: number
  readonly rejeitadas: number
}

export function useImportacao() {
  const etapa = ref<EtapaImportacao>('ARQUIVO')
  const erro = ref<string>('')
  const carregando = ref<boolean>(false)

  const nomeArquivo = ref<string>('')
  const codificacao = ref<string>('')
  const separador = ref<string>(';')
  const cabecalho = ref<readonly string[]>([])
  const mapeamento = ref<readonly (CampoCsv | null)[]>([])
  const linhasBrutas = ref<readonly (readonly string[])[]>([])

  const naturezas = ref<readonly Natureza[]>([])
  const bairros = ref<readonly Bairro[]>([])
  const validacao = ref<ResultadoValidacao | null>(null)
  const decisoesNatureza = ref<Record<string, DecisaoNatureza>>({})
  const decisoesBairro = ref<Record<string, DecisaoBairro>>({})

  const progresso = ref<{ gravadas: number; total: number }>({ gravadas: 0, total: 0 })
  const rejeitadasGravacao = ref<readonly RejeitadaGravacao[]>([])
  const resultado = ref<ResultadoFluxo | null>(null)

  const colunasSemMapeamento = computed<readonly number[]>(() =>
    mapeamento.value.map((m, i) => (m === null ? i : -1)).filter((i) => i >= 0),
  )

  const podeIrParaPrevia = computed<boolean>(() => {
    // Toda coluna precisa estar mapeada a um campo ou explicitamente ignorada.
    return colunasSemMapeamento.value.length === 0 && linhasBrutas.value.length > 0
  })

  async function carregarArquivo(arquivo: File): Promise<void> {
    erro.value = ''
    if (arquivo.size > LIMITE_BYTES) {
      erro.value = 'Arquivo maior que 25 MB. Divida a base em vários arquivos.'
      return
    }
    carregando.value = true
    try {
      const buffer = await arquivo.arrayBuffer()
      const decodificado = decodificarCsv(buffer)
      const sep = detectarSeparador(decodificado.texto)
      const planilha = parseCsv(decodificado.texto, sep)

      if (planilha.linhas.length > LIMITE_LINHAS) {
        erro.value = `O arquivo tem ${planilha.linhas.length} linhas; o limite é 50 mil. Divida em vários arquivos.`
        return
      }
      if (planilha.cabecalho.length === 0) {
        erro.value = 'Não foi possível ler o cabeçalho do arquivo.'
        return
      }

      nomeArquivo.value = arquivo.name
      codificacao.value = decodificado.codificacao
      separador.value = sep
      cabecalho.value = planilha.cabecalho
      mapeamento.value = mapearCabecalho(planilha.cabecalho)
      linhasBrutas.value = planilha.linhas
      await prepararCatalogos()
      etapa.value = 'PREVIA'
      await revalidar()
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha ao ler o arquivo.'
    } finally {
      carregando.value = false
    }
  }

  function mapearColuna(indice: number, campo: CampoCsv | 'IGNORAR'): void {
    const novo = [...mapeamento.value]
    novo[indice] = campo === 'IGNORAR' ? null : campo
    mapeamento.value = novo
  }

  async function prepararCatalogos(): Promise<void> {
    if (naturezas.value.length === 0) naturezas.value = await carregarNaturezas()
    if (bairros.value.length === 0) bairros.value = await carregarBairros()
  }

  /** Revalida com o mapeamento e as decisões atuais (sem gravar nada). */
  async function revalidar(): Promise<void> {
    carregando.value = true
    try {
      const catalogosEfetivos = await catalogosComResolucoes()
      const existentes = await processosExistentes()
      validacao.value = validarLinhas(linhasBrutas.value, mapeamento.value, catalogosEfetivos, existentes)
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha na validação.'
    } finally {
      carregando.value = false
    }
  }

  /**
   * Catálogo efetivo = catálogo do banco + as decisões da prévia:
   * natureza existente apontada para o valor, natureza nova (ainda a criar) e
   * bairro associado (o apelido é gravado no banco na confirmação).
   */
  async function catalogosComResolucoes(): Promise<CatalogosImportacao> {
    const naturezasEfetivas: Natureza[] = [...naturezas.value]
    for (const [valor, decisao] of Object.entries(decisoesNatureza.value)) {
      if (decisao.tipo === 'EXISTENTE') {
        naturezasEfetivas.push({ id: decisao.id, nome: valor.trim().toUpperCase(), situacao: 'ATIVA' })
      } else if (decisao.tipo === 'NOVA') {
        naturezasEfetivas.push({ id: `nova:${chaveComparacao(valor)}`, nome: valor.trim().toUpperCase(), situacao: 'ATIVA' })
      }
    }
    const bairrosEfetivos: Bairro[] = [...bairros.value]
    for (const [valor, decisao] of Object.entries(decisoesBairro.value)) {
      if (decisao.tipo === 'EXISTENTE') {
        bairrosEfetivos.push({
          id: decisao.id,
          nome: valor.trim().toUpperCase(),
          chave: chaveComparacao(valor),
          apelidos: [],
          poligonoVinculado: false,
        })
      }
    }
    return { naturezas: naturezasEfetivas, bairros: bairrosEfetivos }
  }

  function decidirNatureza(valor: string, decisao: DecisaoNatureza): void {
    decisoesNatureza.value = { ...decisoesNatureza.value, [valor]: decisao }
    void revalidar()
  }

  function decidirBairro(valor: string, decisao: DecisaoBairro): void {
    decisoesBairro.value = { ...decisoesBairro.value, [valor]: decisao }
    void revalidar()
  }

  /** Gravação (RF-0.5 a RF-0.7): cria naturezas novas, salva apelidos, insere em lotes. */
  async function confirmarGravacao(): Promise<void> {
    if (validacao.value === null) return
    const cacheEventos = useCacheEventosStore()
    erro.value = ''
    etapa.value = 'GRAVANDO'
    carregando.value = true
    try {
      // 1. Naturezas novas criadas no catálogo.
      for (const [valor, decisao] of Object.entries(decisoesNatureza.value)) {
        if (decisao.tipo === 'NOVA') {
          const criada = await criarNatureza(valor)
          naturezas.value = [...naturezas.value, criada]
        }
      }
      // 2. Apelidos de bairro salvos (RF-0.4).
      for (const [valor, decisao] of Object.entries(decisoesBairro.value)) {
        if (decisao.tipo === 'EXISTENTE') {
          await adicionarApelidoBairro(decisao.id, valor)
        }
      }

      // 3. Revalidação final com catálogo do banco já atualizado.
      await revalidarSemDecisoesPendentes()
      const validas = validacao.value?.validas ?? []

      progresso.value = { gravadas: 0, total: validas.length }
      const rejeitadas = await gravarEmLotes(
        validas.map((v) => v.registro),
        500,
        (gravadas) => {
          progresso.value = { ...progresso.value, gravadas }
        },
      )

      const rejeitadasComLinha = rejeitadas.map((r) => ({
        linha: validas[r.linhaIndice]?.linha ?? 0,
        motivo: r.motivo,
      }))
      rejeitadasGravacao.value = rejeitadasComLinha

      const importadas = validas.length - rejeitadasComLinha.length
      resultado.value = { importadas, rejeitadas: rejeitadasComLinha.length }

      await registrarImportacao({
        nomeArquivo: nomeArquivo.value,
        linhasLidas: linhasBrutas.value.length,
        linhasImportadas: importadas,
        linhasRejeitadas: rejeitadasComLinha.length,
      })

      // RF-1.6: depois de gravar, nenhuma visão pode mostrar dado velho.
      cacheEventos.invalidar()

      etapa.value = 'RESULTADO'
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Falha na gravação.'
      etapa.value = 'PREVIA'
    } finally {
      carregando.value = false
    }
  }

  /** Revalidação final: decisões 'IGNORAR' de natureza continuam bloqueando. */
  async function revalidarSemDecisoesPendentes(): Promise<void> {
    const catalogosEfetivos = await catalogosComResolucoes()
    const existentes = await processosExistentes()
    validacao.value = validarLinhas(linhasBrutas.value, mapeamento.value, catalogosEfetivos, existentes)
  }

  function reiniciar(): void {
    etapa.value = 'ARQUIVO'
    erro.value = ''
    nomeArquivo.value = ''
    codificacao.value = ''
    cabecalho.value = []
    mapeamento.value = []
    linhasBrutas.value = []
    validacao.value = null
    decisoesNatureza.value = {}
    decisoesBairro.value = {}
    progresso.value = { gravadas: 0, total: 0 }
    rejeitadasGravacao.value = []
    resultado.value = null
  }

  /** CSV das rejeitadas no mesmo formato de entrada, com a coluna MOTIVO (RF-0.7). */
  function gerarCsvRejeitadas(): void {
    const porLinha = new Map<number, string>()
    for (const e of todosErros()) {
      const atual = porLinha.get(e.linha) ?? ''
      porLinha.set(e.linha, atual === '' ? e.motivo : `${atual} | ${e.motivo}`)
    }
    const campos = [...cabecalho.value, 'MOTIVO']
    const linhasCsv: string[] = [campos.map(escaparCampo).join(separador.value)]
    for (const [linha, motivo] of porLinha) {
      const bruta = linhasBrutas.value[linha - 2]
      if (bruta === undefined) continue
      linhasCsv.push([...bruta, motivo].map(escaparCampo).join(separador.value))
    }
    const blob = new Blob(['\ufeff', linhasCsv.join('\r\n')], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `rejeitadas-${nomeArquivo.value.replace(/\.csv$/iu, '')}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  function todosErros(): readonly ErroLinhaImportacao[] {
    const daValidacao = validacao.value?.erros ?? []
    const daGravacao = rejeitadasGravacao.value.map((r) => ({
      linha: r.linha,
      coluna: 'GRAVAÇÃO',
      valor: '',
      motivo: r.motivo,
    }))
    return [...daValidacao, ...daGravacao]
  }

  return {
    etapa, erro, carregando,
    nomeArquivo, codificacao, cabecalho, mapeamento, separador, linhasBrutas,
    naturezas, bairros, validacao,
    decisoesNatureza, decisoesBairro,
    progresso, rejeitadasGravacao, resultado,
    colunasSemMapeamento, podeIrParaPrevia,
    carregarArquivo, mapearColuna, decidirNatureza, decidirBairro,
    confirmarGravacao, reiniciar, gerarCsvRejeitadas, todosErros,
  }
}

function escaparCampo(valor: string): string {
  if (/[;,"\n\r]/u.test(valor)) return `"${valor.replace(/"/gu, '""')}"`
  return valor
}
