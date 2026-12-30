import {
  computed,
  nextTick,
  onScopeDispose,
  ref,
  watch,
  type ComputedRef,
  type Ref,
} from 'vue'
import { ROTULOS_STATUS } from '@/components/tabela/colunasEvento'
import { criarEvento, verificarConflitos, verificarImpedimentos, verificarLocaisParecidos } from '@/services/eventos-mutacoes'
import { useAuthStore } from '@/stores/auth'
import type { Natureza, TipoEspaco } from '@/types/catalogo'
import { STATUSES_EVENTO } from '@/types/evento'
import type {
  CampoEvento,
  CamposEvento,
  ConflitoPrevisto,
  LocalParecido,
} from '@/types/formulario'
import type { Evento } from '@/types/evento'
import type { ImpedimentoPrevisto } from '@/services/eventos-mutacoes'
import type { RascunhoTabelaVisao } from '@/types/rascunho'
import type {
  ConflitoDetalhado,
  LocalParecidoDetalhado,
} from '@/types/rascunho'
import type { FiltroRascunho } from '@/types/tabela'
import { FILTRO_RASCUNHO_VAZIO } from '@/types/tabela'
import type { DataISO } from '@/types/tempo'
import { deInstante, hojeMaceio } from '@/utils/datas'
import { citacaoProcessos, formatarDataBR, formatarHora } from '@/utils/formatacao'
import { eGrandePorte } from '@/utils/normalizacao'
import { ErroImpedimento, mensagemImpedimentoPrevisto } from '@/utils/impedimentos'
import {
  CAMPOS_NA_ORDEM,
  eRemocao,
  emCaixaAlta,
  idDoCampo,
  mascararDataDigitada,
  mascararHorarioColunaDigitado,
  mascararMomentoDigitado,
  proximoCampo,
  tipoEspacoPrevisto,
} from '@/utils/rascunho'
import {
  camposNovoEvento,
  validarCampos,
  type ValidacaoEvento,
} from '@/utils/validacao-evento'

/**
 * Estado da linha de rascunho no fim da tabela (RF-2.3). A linha não entra em
 * filtro, busca, ordenação nem paginação: vive fora do pipeline de dados e só
 * grava quando todas as obrigatórias estão válidas. A verificação de conflitos
 * é a mesma do formulário (RF-4.11), com espera de 450 ms.
 */

export interface RascunhoTabelaOpcoes {
  readonly naturezas: Ref<readonly Natureza[]>
  readonly tiposEspaco: Ref<readonly TipoEspaco[]>
  /** Chamado após a gravação, com a primeira data do evento criado. */
  readonly aoCriado: (dataPrimeira: DataISO) => void
  /** Busca um evento gravado pelo ID (para exibir a data de solicitação no aviso de conflito). */
  readonly buscarEventoPorId: (id: string) => Evento | undefined
}

export interface RascunhoTabelaApi {
  readonly ativo: Ref<boolean>
  readonly visao: ComputedRef<RascunhoTabelaVisao | null>
  /** Filtro progressivo que a linha impõe à tabela enquanto é preenchida. */
  readonly filtro: ComputedRef<FiltroRascunho>
  abrir(): void
  descartar(): void
  salvar(): Promise<void>
  aoEditarCelula(campo: CampoEvento, evento: Event): void
  aoFocarCelula(campo: CampoEvento): void
  aoSairCelula(campo: CampoEvento): void
  aoTeclarCelula(campo: CampoEvento, evento: KeyboardEvent): void
  /** @internal Exposto apenas para testes. */
  _impedimentosPrevistos?: { value: readonly ImpedimentoPrevisto[] }
}

const ATRASO_CONFLITOS_MS = 450

export function useRascunhoTabela(opcoes: RascunhoTabelaOpcoes): RascunhoTabelaApi {
  const auth = useAuthStore()
  const ativo = ref<boolean>(false)
  const campos = ref<CamposEvento>(camposNovoEvento())
  const tocados = ref<Set<CampoEvento>>(new Set())
  const tentouSalvar = ref<boolean>(false)
  const salvando = ref<boolean>(false)
  const erroGeral = ref<string>('')
  const conflitos = ref<readonly ConflitoPrevisto[]>([])
  const locaisParecidos = ref<readonly LocalParecido[]>([])
  const conferindoConflitos = ref<boolean>(false)
  const conflitosConferidos = ref<boolean>(false)
  const precisaConfirmar = ref<boolean>(false)
  const erroConflito = ref<string>('')
  const erroImpedimento = ref<string>('')
  /** Impedimentos ativos que cobrem o local/período digitado (prévia). */
  const impedimentosPrevistos = ref<readonly ImpedimentoPrevisto[]>([])
  /** Valores da célula no momento em que recebeu o foco (base do Esc). */
  const fotografia = ref<CamposEvento | null>(null)

  const validacao = computed<ValidacaoEvento>(() => validarCampos(campos.value))

  const tipoEspaco = computed<string>(() =>
    tipoEspacoPrevisto(campos.value.endereco, opcoes.tiposEspaco.value),
  )

  const grandePorte = computed<boolean>(() => eGrandePorte(validacao.value.publico))

  const textoOcorrencias = computed<string>(() => {
    const lista = validacao.value.ocorrencias
    if (lista.length === 0) return ''
    const datas = lista.map((ocorrencia) => formatarDataBR(ocorrencia.data))
    return `${lista.length} ${lista.length === 1 ? 'data' : 'datas'}: ${datas.join(', ')}`
  })

  const conflitosTexto = computed<readonly string[]>(() =>
    conflitos.value.map((conflito) => {
      const inicio = deInstante(conflito.inicio)
      const fim = deInstante(conflito.fim)
      return `${conflito.numeroProcesso} · ${conflito.nomeEvento} · ${formatarDataBR(inicio.data)} ${formatarHora(inicio.minutos)} às ${formatarDataBR(fim.data)} ${formatarHora(fim.minutos)}`
    }),
  )

  const locaisParecidosTexto = computed<readonly string[]>(() =>
    locaisParecidos.value.map((parecido) => {
      const inicio = deInstante(parecido.inicio)
      const fim = deInstante(parecido.fim)
      return `${parecido.numeroProcesso} · ${parecido.nomeEvento} · local "${parecido.endereco}" · ${formatarDataBR(inicio.data)} ${formatarHora(inicio.minutos)} às ${formatarDataBR(fim.data)} ${formatarHora(fim.minutos)}`
    }),
  )

  const conflitosDetalhados = computed<readonly ConflitoDetalhado[]>(() =>
    conflitos.value.map((conflito) => {
      const evento = opcoes.buscarEventoPorId(conflito.eventoId)
      const solicitacao = evento ? formatarDataBR(evento.solicitacao) : ''
      return {
        eventoId: conflito.eventoId,
        numeroProcesso: conflito.numeroProcesso,
        nomeEvento: conflito.nomeEvento,
        status: conflito.status,
        endereco: '',
        inicio: conflito.inicio,
        fim: conflito.fim,
        solicitacao,
      }
    }),
  )

  const locaisParecidosDetalhados = computed<readonly LocalParecidoDetalhado[]>(
    () =>
      locaisParecidos.value.map((parecido) => {
        const evento = opcoes.buscarEventoPorId(parecido.eventoId)
        const solicitacao = evento ? formatarDataBR(evento.solicitacao) : ''
        return {
          eventoId: parecido.eventoId,
          numeroProcesso: parecido.numeroProcesso,
          nomeEvento: parecido.nomeEvento,
          status: parecido.status,
          endereco: parecido.endereco,
          inicio: parecido.inicio,
          fim: parecido.fim,
          solicitacao,
        }
      }),
  )

  const mensagemConflito = computed<string>(() => {
    if (erroConflito.value.length > 0) return erroConflito.value
    if (campos.value.bairroTexto.trim().length === 0 || validacao.value.ocupacao.length === 0) {
      return 'Preencha bairro, datas e horário para verificar conflitos.'
    }
    if (conferindoConflitos.value) return 'Verificando conflitos de bairro…'
    if (!conflitosConferidos.value) return ''
    if (conflitos.value.length === 0) {
      if (locaisParecidos.value.length > 0) {
        const total = locaisParecidos.value.length
        const processos = locaisParecidos.value.map((p) => p.numeroProcesso)
        return `Nenhum conflito exato de bairro. ${total} ${total === 1 ? 'evento está' : 'eventos estão'} em local parecido no período${citacaoProcessos(processos)} — confira se é o mesmo lugar.`
      }
      return 'Nenhum conflito de bairro no período informado.'
    }
    const processos = conflitos.value.map((c) => c.numeroProcesso)
    return `${conflitos.value.length} ${conflitos.value.length === 1 ? 'evento já ocupa' : 'eventos já ocupam'} este bairro no período informado${citacaoProcessos(processos)}.`
  })

  const resumoPendente = computed<string>(() => {
    const total = Object.keys(validacao.value.erros).length
    if (total === 0) return 'Linha válida — confirme para gravar o evento.'
    if (!tentouSalvar.value && tocados.value.size === 0) {
      return 'Preencha a linha e confirme com ✓ ou Ctrl+Enter.'
    }
    return `${total} ${total === 1 ? 'campo precisa' : 'campos precisam'} de ajuste para gravar.`
  })

  function erroDe(campo: CampoEvento): string {
    if (!tentouSalvar.value && !tocados.value.has(campo)) return ''
    return validacao.value.erros[campo] ?? ''
  }

  const visao = computed<RascunhoTabelaVisao | null>(() => {
    if (!ativo.value) return null
    const erros: Partial<Record<CampoEvento, string>> = {}
    for (const campo of CAMPOS_NA_ORDEM) {
      const mensagem = erroDe(campo)
      if (mensagem.length > 0) erros[campo] = mensagem
    }
    return {
      campos: campos.value,
      erros,
      naturezas: opcoes.naturezas.value,
      statuses: STATUSES_EVENTO,
      rotulosStatus: ROTULOS_STATUS,
      tipoEspaco: tipoEspaco.value,
      grandePorte: grandePorte.value,
      ocorrencias: textoOcorrencias.value,
      resumo: resumoPendente.value,
      mensagemConflito: mensagemConflito.value,
      conflitos: conflitosTexto.value,
      locaisParecidos: locaisParecidosTexto.value,
      conflitosDetalhados: conflitosDetalhados.value,
      locaisParecidosDetalhados: locaisParecidosDetalhados.value,
      salvando: salvando.value,
      erroGeral: erroGeral.value,
      erroImpedimento: erroImpedimento.value,
      impedimentosPrevistos: impedimentosPrevistos.value,
      precisaConfirmar: precisaConfirmar.value,
      valido: validacao.value.valido,
    }
  })

  // -------------------------------------------------------------------------
  // Filtro progressivo que a linha impõe à tabela (RF-2.3): primeiro pelo
  // período digitado; com bairro e prévia respondida, só para os eventos
  // apontados como conflito exato ou local parecido. Espelha o que a prévia
  // mostra, para a tabela e o aviso nunca dizerem coisas diferentes.
  // -------------------------------------------------------------------------

  const filtro = computed<FiltroRascunho>(() => {
    if (!ativo.value) return FILTRO_RASCUNHO_VAZIO
    const datas = validacao.value.ocorrencias.map((ocorrencia) => ocorrencia.data)
    if (datas.length === 0) return FILTRO_RASCUNHO_VAZIO
    const de = datas.reduce((a, b) => (a < b ? a : b))
    const ate = datas.reduce((a, b) => (a > b ? a : b))
    const emPeriodo: FiltroRascunho = { fase: 'PERIODO', ids: null, de, ate }
    if (campos.value.bairroTexto.trim().length === 0) return emPeriodo
    if (!conflitosConferidos.value || conferindoConflitos.value) return emPeriodo
    if (erroConflito.value.length > 0) return emPeriodo
    const ids = new Set<string>()
    for (const conflito of conflitos.value) ids.add(conflito.eventoId)
    for (const parecido of locaisParecidos.value) ids.add(parecido.eventoId)
    return { fase: 'LOCAL', ids, de, ate }
  })

  // -------------------------------------------------------------------------
  // Prévia de conflitos (debounce): só a última resposta vale.
  // Usa AbortController para cancelar RPCs em voo (evita race conditions
  // e economiza banda/CPU em hardware modesto).
  // -------------------------------------------------------------------------

  let abortController: AbortController | null = null
  let timerConflitos: ReturnType<typeof setTimeout> | undefined

  function cancelarConflitos(): void {
    abortController?.abort()
    abortController = null
    if (timerConflitos !== undefined) {
      clearTimeout(timerConflitos)
      timerConflitos = undefined
    }
    conferindoConflitos.value = false
  }

  async function conferirConflitos(): Promise<void> {
    if (!ativo.value) return
    const atual = validacao.value
    const bairro = campos.value.bairroTexto.trim()
    const endereco = campos.value.endereco.trim()
    if (atual.ocupacao.length === 0 || (bairro.length === 0 && endereco.length === 0)) {
      conflitos.value = []
      locaisParecidos.value = []
      conflitosConferidos.value = false
      erroConflito.value = ''
      erroImpedimento.value = ''
      impedimentosPrevistos.value = []
      return
    }
    // Cancela RPC anterior se ainda estiver em voo
    abortController?.abort()
    abortController = new AbortController()
    const signal = abortController.signal

    conferindoConflitos.value = true
    erroConflito.value = ''
    locaisParecidos.value = []
    try {
      const [lista, impedimentos] = await Promise.all([
        bairro.length > 0
          ? verificarConflitos(campos.value.bairroTexto, atual.ocupacao, null, signal)
          : Promise.resolve([] as readonly ConflitoPrevisto[]),
        endereco.length > 0
          ? verificarImpedimentos(campos.value.endereco, atual.ocupacao, signal).catch(
              () => [] as readonly ImpedimentoPrevisto[],
            )
          : Promise.resolve([] as readonly ImpedimentoPrevisto[]),
      ])
      if (signal.aborted) return
      conflitos.value = lista
      conflitosConferidos.value = bairro.length > 0
      impedimentosPrevistos.value = impedimentos ?? []
      const impedimento = impedimentos[0]
      erroImpedimento.value =
        impedimento === undefined
          ? ''
          : mensagemImpedimentoPrevisto(impedimento.motivo, impedimento.inicio, impedimento.fim)
      if (lista.length > 0) return
      // Sem conflito exato: procura grafias parecidas apenas como aviso.
      try {
        const parecidos = await verificarLocaisParecidos(
          campos.value.endereco,
          atual.ocupacao,
          null,
          signal,
        )
        if (signal.aborted) return
        locaisParecidos.value = parecidos
      } catch {
        if (signal.aborted) return
        locaisParecidos.value = []
      }
    } catch (e) {
      if (signal.aborted) return
      erroConflito.value = e instanceof Error ? e.message : 'Falha ao verificar conflitos.'
    } finally {
      if (!signal.aborted) conferindoConflitos.value = false
    }
  }

  watch(
    () => [
      campos.value.bairroTexto,
      campos.value.endereco,
      campos.value.datasTexto,
      campos.value.horarioTexto,
      campos.value.montagemTexto,
      campos.value.desmontagemTexto,
    ],
    () => {
      if (!ativo.value) return
      if (timerConflitos !== undefined) clearTimeout(timerConflitos)
      precisaConfirmar.value = false
      timerConflitos = setTimeout(() => {
        void conferirConflitos()
      }, ATRASO_CONFLITOS_MS)
    },
  )

  onScopeDispose(cancelarConflitos)

  // -------------------------------------------------------------------------
  // Abrir, editar e descartar
  // -------------------------------------------------------------------------

  function limparEstado(): void {
    ativo.value = false
    campos.value = camposNovoEvento()
    tocados.value = new Set<CampoEvento>()
    tentouSalvar.value = false
    salvando.value = false
    erroGeral.value = ''
    erroImpedimento.value = ''
    conflitos.value = []
    locaisParecidos.value = []
    conferindoConflitos.value = false
    conflitosConferidos.value = false
    precisaConfirmar.value = false
    erroConflito.value = ''
    fotografia.value = null
    cancelarConflitos()
  }

  function abrir(): void {
    if (!auth.podeEscrever) return
    if (ativo.value) {
      document.getElementById(idDoCampo('numeroProcesso'))?.focus()
      return
    }
    limparEstado()
    ativo.value = true
    fotografia.value = { ...campos.value }
    void nextTick(() => {
      document.getElementById(idDoCampo('numeroProcesso'))?.focus()
    })
  }

  function descartar(): void {
    limparEstado()
  }

  function aoEditarCelula(campo: CampoEvento, evento: Event): void {
    if (!auth.podeEscrever) return
    const alvo = evento.target as HTMLInputElement | HTMLSelectElement | null
    let valor = alvo?.value ?? ''
    const textoOriginal = valor
    const entradaTexto =
      typeof HTMLInputElement !== 'undefined' && alvo instanceof HTMLInputElement
        ? alvo
        : null
    const posicaoCursor = campo === 'horarioTexto' ? entradaTexto?.selectionStart ?? null : null
    if (!eRemocao(evento)) {
      if (campo === 'datasTexto') valor = mascararDataDigitada(valor)
      else if (campo === 'horarioTexto') {
        const formatado = mascararHorarioColunaDigitado(valor)
        if (formatado === null) {
          const anterior = campos.value.horarioTexto
          if (alvo !== null) alvo.value = anterior
          if (entradaTexto !== null && posicaoCursor !== null) {
            const cursor = Math.min(posicaoCursor, anterior.length)
            entradaTexto.setSelectionRange(cursor, cursor)
          }
          return
        }
        valor = formatado
      }
      else if (campo === 'montagemTexto' || campo === 'desmontagemTexto') {
        valor = mascararMomentoDigitado(valor)
      }
    }
    valor = emCaixaAlta(campo, valor)
    if (alvo !== null && alvo.value !== valor) {
      alvo.value = valor
      if (entradaTexto !== null && posicaoCursor !== null) {
        const prefixo = mascararHorarioColunaDigitado(textoOriginal.slice(0, posicaoCursor))
        const cursor = prefixo === null ? valor.length : Math.min(prefixo.length, valor.length)
        entradaTexto.setSelectionRange(cursor, cursor)
      }
    }
    precisaConfirmar.value = false
    campos.value = { ...campos.value, [campo]: valor }
  }

  function aoFocarCelula(_campo: CampoEvento): void {
    fotografia.value = { ...campos.value }
  }

  function aoSairCelula(campo: CampoEvento): void {
    tocados.value.add(campo)
  }

  function restaurarCelula(campo: CampoEvento, evento: KeyboardEvent): void {
    const anterior = fotografia.value
    if (anterior === null) return
    const valor = anterior[campo]
    const alvo = evento.target as HTMLInputElement | HTMLSelectElement | null
    // Converter boolean para string para checkbox (interdicaoVia)
    const valorString = typeof valor === 'boolean' ? (valor ? 'true' : 'false') : valor
    if (alvo !== null) alvo.value = valorString
    precisaConfirmar.value = false
    campos.value = { ...campos.value, [campo]: valor }
  }

  function focarPrimeiroErro(): void {
    const campo = validacao.value.primeiroErro
    if (campo === null) return
    document.getElementById(idDoCampo(campo))?.focus()
  }

  function aoTeclarCelula(campo: CampoEvento, evento: KeyboardEvent): void {
    if ((evento.ctrlKey || evento.metaKey) && evento.key === 'Enter') {
      evento.preventDefault()
      void salvar()
      return
    }
    if (evento.key === 'Escape') {
      evento.preventDefault()
      restaurarCelula(campo, evento)
      return
    }
    if (evento.key !== 'Enter') return
    evento.preventDefault()
    const proximo = proximoCampo(campo)
    if (proximo === null) {
      const alvo = document.getElementById(idDoCampo(campo))
      if (alvo instanceof HTMLElement) alvo.blur()
      return
    }
    document.getElementById(idDoCampo(proximo))?.focus()
  }

  // -------------------------------------------------------------------------
  // Gravação
  // -------------------------------------------------------------------------

  async function salvar(): Promise<void> {
    if (!auth.podeEscrever) {
      erroGeral.value = 'Perfil de leitura não pode criar eventos.'
      return
    }
    if (!ativo.value || salvando.value) return
    tentouSalvar.value = true
    if (!validacao.value.valido) {
      focarPrimeiroErro()
      return
    }
    /** Bloqueio preventivo: se o local/período está impedido, o botão
     *  já está desabilitado na UI, mas esta guarda evita o envio por
     *  teclado/ataalho ou race condition entre prévia e clique. */
    if (impedimentosPrevistos.value.length > 0) {
      const primeiro = impedimentosPrevistos.value[0]!
      erroImpedimento.value = impedimentosPrevistos.value.length === 1
        ? mensagemImpedimentoPrevisto(primeiro.motivo, primeiro.inicio, primeiro.fim)
        : 'Não é possível salvar: há impedimentos ativos para este local e período.'
      erroGeral.value = ''
      return
    }
    salvando.value = true
    erroGeral.value = ''
    erroImpedimento.value = ''
    try {
      const lista = await verificarConflitos(campos.value.bairroTexto, validacao.value.ocupacao, null)
      conflitos.value = lista
      conflitosConferidos.value = true
      if (lista.length > 0 && !precisaConfirmar.value) {
        precisaConfirmar.value = true
        return
      }
      const dataPrimeira = validacao.value.ocorrencias[0]?.data ?? hojeMaceio()
      await criarEvento(campos.value)
      limparEstado()
      opcoes.aoCriado(dataPrimeira)
    } catch (e) {
      if (e instanceof ErroImpedimento) {
        erroImpedimento.value = e.message
        erroGeral.value = ''
      } else {
        const mensagem = e instanceof Error ? e.message : 'Não foi possível gravar o evento.'
        erroGeral.value = mensagem
        erroImpedimento.value = ''
      }
    } finally {
      salvando.value = false
    }
  }

  return {
    ativo,
    visao,
    filtro,
    abrir,
    descartar,
    salvar,
    aoEditarCelula,
    aoFocarCelula,
    aoSairCelula,
    aoTeclarCelula,
    /** @internal Exposto apenas para testes. */
    _impedimentosPrevistos: impedimentosPrevistos,
  }
}
