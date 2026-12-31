import { computed, onMounted, onScopeDispose, ref, watch, type ComputedRef, type Ref } from 'vue'
import { ROTULOS_STATUS } from '@/components/tabela/colunasEvento'
import {
  atualizarEvento, criarEvento, verificarConflitos, verificarImpedimentos, verificarLocaisParecidos,
} from '@/services/eventos-mutacoes'
import type { ImpedimentoPrevisto } from '@/services/eventos-mutacoes'
import type { Bairro, Natureza } from '@/types/catalogo'
import { STATUSES_EVENTO } from '@/types/evento'
import type { Evento } from '@/types/evento'
import type { DataISO } from '@/types/tempo'
import type {
  CampoEvento,
  CamposEvento,
  ConflitoPrevisto,
  LocalParecido,
} from '@/types/formulario'
import { deInstante } from '@/utils/datas'
import { citacaoProcessos, formatarDataBR, formatarHora } from '@/utils/formatacao'
import { ErroImpedimento, mensagemImpedimentoPrevisto } from '@/utils/impedimentos'
import {
  camposDeEvento,
  camposNovoEvento,
  validarCampos,
  type ValidacaoEvento,
} from '@/utils/validacao-evento'
import {
  mascararDataDigitada,
  mascararHorarioColunaDigitado,
  mascararMomentoDigitado,
  eRemocao,
} from '@/utils/rascunho'
import { validadeAlvara, cruzaMeiaNoite } from '@/utils/compositor-datas'

/**
 * Formulário de criação/edição de evento (RF-2.3): estado dos campos,
 * validação imediata por campo, prévia de ocorrências e verificação de
 * conflitos com o mesmo bairro antes de salvar. A gravação passa pelo serviço;
 * o banco recalcula os derivados. Ao fechar, o pai recarrega o mês.
 */

export interface FormularioEventoProps {
  /** null = novo evento. */
  readonly evento: Evento | null
  readonly naturezas: readonly Natureza[]
  readonly bairros: readonly Bairro[]
  /** Data pré-preenchida no campo Datas ao criar um evento pelo calendário. */
  readonly dataInicial?: string | undefined
}

export interface FormularioEventoEmits {
  (e: 'salvo', mensagem: string, primeiraData?: DataISO): void
  (e: 'cancelar'): void
}

export interface FormularioEventoApi {
  readonly campos: Ref<CamposEvento>
  readonly validacao: ComputedRef<ValidacaoEvento>
  readonly titulo: ComputedRef<string>
  readonly subtitulo: ComputedRef<string>
  readonly salvando: Ref<boolean>
  readonly erroGeral: Ref<string>
  readonly avisos: ComputedRef<readonly string[]>
  readonly conflitos: Ref<readonly ConflitoPrevisto[]>
  readonly locaisParecidos: Ref<readonly LocalParecido[]>
  readonly conferindoConflitos: Ref<boolean>
  readonly conflitosConferidos: Ref<boolean>
  readonly precisaConfirmar: Ref<boolean>
  readonly erroConflito: Ref<string>
  readonly erroImpedimento: Ref<string>
  readonly impedimentosPrevistos: Ref<readonly ImpedimentoPrevisto[]>
  readonly conflitosTexto: ComputedRef<readonly string[]>
  readonly locaisParecidosTexto: ComputedRef<readonly string[]>
  readonly mensagemConflito: ComputedRef<string>
  readonly resumoErros: ComputedRef<string>
  readonly textoOcorrencias: ComputedRef<string>
  readonly textoMontagem: ComputedRef<string>
  readonly textoDesmontagem: ComputedRef<string>
  readonly textoDesmontagemCompleto: ComputedRef<string>
  readonly validadeAlvara: ComputedRef<string>
  readonly eGrandePorte: ComputedRef<boolean>
  readonly statuses: typeof STATUSES_EVENTO
  readonly rotulosStatus: typeof ROTULOS_STATUS
  erroDe(campo: CampoEvento): string
  aoEditarCampo(campo: CampoEvento, evento: Event): void
  aoSairCampo(campo: CampoEvento): void
  definirDatasTexto(valor: string): void
  salvar(): Promise<void>
  cancelar(): void
}

const ATRASO_CONFLITOS_MS = 450

export function useFormularioEvento(
  props: FormularioEventoProps,
  emit: FormularioEventoEmits,
): FormularioEventoApi {
  const campos = ref<CamposEvento>(
    props.evento === null ? camposNovoEvento(props.dataInicial) : camposDeEvento(props.evento),
  )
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

  const validacao = computed<ValidacaoEvento>(() =>
    validarCampos(campos.value, { exigirDocumentos: props.evento === null }),
  )

  const titulo = computed<string>(() =>
    props.evento === null ? 'Novo evento' : 'Editar evento',
  )
  const subtitulo = computed<string>(() =>
    props.evento === null
      ? 'Preencha os dados; as datas e os horários são validados ao salvar.'
      : `${props.evento.numeroProcesso} · alterações recalculam as datas e o local.`,
  )

  const avisos = computed<readonly string[]>(() => validacao.value.avisos)

  const textoOcorrencias = computed<string>(() => {
    const lista = validacao.value.ocorrencias
    if (lista.length === 0) return ''
    const datas = lista.map((o) => formatarDataBR(o.data))
    return `${lista.length} ${lista.length === 1 ? 'data' : 'datas'}: ${datas.join(', ')}`
  })

  const textoMontagem = computed<string>(() => {
    const momento = validacao.value.montagem.momento
    if (momento === null) return 'assume o início da primeira ocorrência'
    return `${formatarDataBR(momento.data)} às ${formatarHora(momento.minutos)}`
  })

  const textoDesmontagem = computed<string>(() => {
    const momento = validacao.value.desmontagem.momento
    if (momento === null) return 'assume o término da última ocorrência'
    return `${formatarDataBR(momento.data)} às ${formatarHora(momento.minutos)}`
  })

  const textoDesmontagemCompleto = computed<string>(() => {
    const momento = validacao.value.desmontagem.momento
    const ultima = validacao.value.ocorrencias[validacao.value.ocorrencias.length - 1]
    if (momento === null) return 'assume o término da última ocorrência'
    const base = `${formatarDataBR(momento.data)} às ${formatarHora(momento.minutos)}`
    if (ultima && momento.data > ultima.data) {
      return `${base} (dia seguinte)`
    }
    if (ultima && cruzaMeiaNoite(ultima.horario.fim)) {
      return `${base} — evento termina no dia seguinte`
    }
    return base
  })

  const validadeAlvaraTexto = computed<string>(() => {
    const data = validadeAlvara(validacao.value.desmontagem, validacao.value.ocorrencias)
    if (!data) return '—'
    return formatarDataBR(data)
  })

  const eGrandePorte = computed<boolean>(() => (validacao.value.publico ?? 0) >= 500)

  const conflitosTexto = computed<readonly string[]>(() =>
    conflitos.value.map((c) => {
      const inicio = deInstante(c.inicio)
      const fim = deInstante(c.fim)
      return `${c.numeroProcesso} · ${c.nomeEvento} · ${formatarDataBR(inicio.data)} ${formatarHora(inicio.minutos)} às ${formatarDataBR(fim.data)} ${formatarHora(fim.minutos)}`
    }),
  )

  const locaisParecidosTexto = computed<readonly string[]>(() =>
    locaisParecidos.value.map((p) => {
      const inicio = deInstante(p.inicio)
      const fim = deInstante(p.fim)
      return `${p.numeroProcesso} · ${p.nomeEvento} · local "${p.endereco}" · ${formatarDataBR(inicio.data)} ${formatarHora(inicio.minutos)} às ${formatarDataBR(fim.data)} ${formatarHora(fim.minutos)}`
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

  const resumoErros = computed<string>(() => {
    if (!tentouSalvar.value) return ''
    const total = Object.keys(validacao.value.erros).length
    if (total === 0) return ''
    return `Corrija ${total} ${total === 1 ? 'campo' : 'campos'} antes de salvar.`
  })

  function erroDe(campo: CampoEvento): string {
    if (!tentouSalvar.value && !tocados.value.has(campo)) return ''
    return validacao.value.erros[campo] ?? ''
  }

  function aoEditarCampo(campo: CampoEvento, evento: Event): void {
    const alvo = evento.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null
    let valor = alvo?.value ?? ''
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
    if (alvo !== null && alvo.value !== valor) {
      alvo.value = valor
      if (entradaTexto !== null && posicaoCursor !== null) {
        const prefixo = mascararHorarioColunaDigitado(valor.slice(0, posicaoCursor))
        const cursor = prefixo === null ? valor.length : Math.min(prefixo.length, valor.length)
        entradaTexto.setSelectionRange(cursor, cursor)
      }
    }
    precisaConfirmar.value = false
    campos.value = { ...campos.value, [campo]: valor }
  }

  function definirDatasTexto(valor: string): void {
    precisaConfirmar.value = false
    tocados.value.add('datasTexto')
    campos.value = { ...campos.value, datasTexto: valor }
  }

  function aoSairCampo(campo: CampoEvento): void {
    tocados.value.add(campo)
  }

  function focarPrimeiroErro(): void {
    const campo = validacao.value.primeiroErro
    if (campo === null) return
    document.getElementById(`campo-${campo}`)?.focus()
  }

  // -------------------------------------------------------------------------
  // Prévia de conflitos (debounce): só vale a última resposta.
  // Usa AbortController para cancelar RPCs em voo (evita race conditions
  // e economiza banda/CPU em hardware modesto).
  // -------------------------------------------------------------------------

  let abortController: AbortController | null = null
  let timerConflitos: ReturnType<typeof setTimeout> | undefined

  async function conferirConflitos(): Promise<void> {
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
          ? verificarConflitos(
              campos.value.bairroTexto,
              atual.ocupacao,
              props.evento?.id ?? null,
              signal,
            )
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
          props.evento?.id ?? null,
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
      if (timerConflitos !== undefined) clearTimeout(timerConflitos)
      precisaConfirmar.value = false
      timerConflitos = setTimeout(() => {
        void conferirConflitos()
      }, ATRASO_CONFLITOS_MS)
    },
  )

  onScopeDispose(() => {
    abortController?.abort()
    if (timerConflitos !== undefined) clearTimeout(timerConflitos)
  })

  // Evento em edição: a checagem já aparece aberta.
  onMounted(() => {
    if (props.evento !== null) void conferirConflitos()
  })

  // -------------------------------------------------------------------------
  // Gravação
  // -------------------------------------------------------------------------

  async function salvar(): Promise<void> {
    tentouSalvar.value = true
    if (!validacao.value.valido) {
      focarPrimeiroErro()
      return
    }
    if (salvando.value) return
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
      const lista = await verificarConflitos(
        campos.value.bairroTexto,
        validacao.value.ocupacao,
        props.evento?.id ?? null,
      )
      conflitos.value = lista
      conflitosConferidos.value = true
      if (lista.length > 0 && !precisaConfirmar.value) {
        precisaConfirmar.value = true
        return
      }
      if (props.evento === null) {
        await criarEvento(campos.value)
        emit('salvo', 'Evento criado com sucesso.', validacao.value.ocorrencias[0]?.data)
      } else {
        await atualizarEvento(props.evento.id, campos.value)
        emit('salvo', 'Evento atualizado com sucesso.', validacao.value.ocorrencias[0]?.data)
      }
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

  function cancelar(): void {
    emit('cancelar')
  }

  return {
    campos,
    validacao,
    titulo,
    subtitulo,
    salvando,
    erroGeral,
    avisos,
    conflitos,
    locaisParecidos,
    conferindoConflitos,
    conflitosConferidos,
    precisaConfirmar,
    erroConflito,
    erroImpedimento,
    impedimentosPrevistos,
    conflitosTexto,
    locaisParecidosTexto,
    mensagemConflito,
    resumoErros,
    textoOcorrencias,
    textoMontagem,
    textoDesmontagem,
    textoDesmontagemCompleto,
    validadeAlvara: validadeAlvaraTexto,
    eGrandePorte,
    statuses: STATUSES_EVENTO,
    rotulosStatus: ROTULOS_STATUS,
    erroDe,
    aoEditarCampo,
    aoSairCampo,
    definirDatasTexto,
    salvar,
    cancelar,
  }
}
