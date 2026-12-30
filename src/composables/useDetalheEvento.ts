import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  carregarAutoria,
  registrarAcessoEvento,
  registrarExportacaoDocumento,
  type AutoriaEvento,
} from '@/services/auditoria'
import { carregarDiretoresAlvara } from '@/services/admin'
import { carregarHistorico } from '@/services/conflitos'
import { baixarDocumento, gerarAlvara, gerarDeclaracao } from '@/services/documentos'
import { excluirEvento } from '@/services/eventos-mutacoes'
import { carregarMeuPerfil } from '@/services/perfil'
import { useAuthStore } from '@/stores/auth'
import { useCacheConflitosStore } from '@/stores/cacheConflitos'
import type { Evento } from '@/types/evento'
import { indiceDeConflitos, ROTULOS_TIPO_CONFLITO, type ConflitoDoEvento } from '@/utils/kanban'
import { adicionarDias } from '@/utils/datas'
import { validarNumeroAlvara, type TipoDocumento } from '@/utils/documentos'
import { formatarDataBR, formatarHora } from '@/utils/formatacao'

/**
 * Modal de detalhe do evento (RF-1.4): todos os campos em modo leitura, as
 * ocorrências resolvidas, o histórico de status (RF-4.5), o indicador de
 * conflito com clique para o kanban (RF-4.8) e a exclusão lógica com
 * confirmação — permitida apenas ao administrador (o botão só aparece para
 * ele e o serviço repete a checagem).
 */

export interface DetalheEventoProps {
  readonly evento: Evento
  readonly eAdmin: boolean
}

export interface DetalheEventoEmits {
  (e: 'editar'): void
  (e: 'excluido', mensagem: string): void
  (e: 'fechar'): void
}

export interface ItemDetalhe {
  readonly rotulo: string
  readonly valor: string
}

export interface SecaoDetalhe {
  readonly titulo: string
  readonly itens: readonly ItemDetalhe[]
}

/** Conflito do evento e o mês em que ele foi detectado (para abrir a raia). */
export interface ConflitoDoDetalhe {
  readonly conflito: ConflitoDoEvento
  readonly ano: number
  readonly mes: number
}

export interface ItemHistorico {
  /** Quando: data e hora da mudança. */
  readonly quando: string
  /** Mudança: "de X para Y" ou "criado como Y". */
  readonly mudanca: string
  /** Quem decidiu (e-mail) ou "—". */
  readonly por: string
  /** Observação da decisão (caixa alta), quando houver. */
  readonly observacao: string | null
}

export interface DetalheEventoApi {
  readonly podeEscrever: ComputedRef<boolean>
  readonly secoes: ComputedRef<readonly SecaoDetalhe[]>
  readonly ocorrencias: ComputedRef<readonly string[]>
  readonly historico: Ref<readonly ItemHistorico[]>
  readonly historicoCarregando: Ref<boolean>
  readonly conflito: Ref<ConflitoDoDetalhe | null>
  readonly rotuloConflito: ComputedRef<string>
  readonly classeConflito: ComputedRef<string>
  abrirConflito(): void
  readonly confirmandoExclusao: Ref<boolean>
  readonly excluindo: Ref<boolean>
  readonly exportando: Ref<TipoDocumento | null>
  readonly solicitandoNumeroAlvara: Ref<boolean>
  readonly numeroAlvara: Ref<string>
  readonly erroAlvara: Ref<string>
  readonly erro: Ref<string>
  pedirExclusao(): void
  cancelarExclusao(): void
  confirmarExclusao(): Promise<void>
  abrirExportacaoAlvara(): void
  cancelarExportacaoAlvara(): void
  confirmarExportacaoAlvara(): Promise<void>
  exportarDeclaracao(): Promise<void>
  editar(): void
  fechar(): void
}

function ouTraco(valor: string): string {
  return valor.trim().length === 0 ? '—' : valor
}

function dataHora(data: string, minutos: number): string {
  return `${formatarDataBR(data)} às ${formatarHora(minutos)}`
}

export function useDetalheEvento(
  props: DetalheEventoProps,
  emit: DetalheEventoEmits,
): DetalheEventoApi {
  const router = useRouter()
  const cacheConflitos = useCacheConflitosStore()
  const auth = useAuthStore()
  const podeEscrever = computed<boolean>(() => auth.podeEscrever)
  const confirmandoExclusao = ref<boolean>(false)
  const excluindo = ref<boolean>(false)
  const exportando = ref<TipoDocumento | null>(null)
  const solicitandoNumeroAlvara = ref<boolean>(false)
  const numeroAlvara = ref<string>('')
  const erroAlvara = ref<string>('')
  const erro = ref<string>('')
  const autoria = ref<AutoriaEvento | null>(null)

  const ocorrencias = computed<readonly string[]>(() =>
    props.evento.blocosDatas.map((bloco) => {
      const inicio = bloco.inicio === bloco.fim ? formatarDataBR(bloco.inicio) : `${formatarDataBR(bloco.inicio)} a ${formatarDataBR(bloco.fim)}`
      return `${bloco.tipo === 'INTERVALO' ? 'Intervalo' : 'Data'} · ${inicio} · ${props.evento.horarioTexto}`
    }),
  )

  const secoes = computed<readonly SecaoDetalhe[]>(() => {
    const e = props.evento
    return [
      {
        titulo: 'Identificação',
        itens: [
          { rotulo: 'Nº processo', valor: e.numeroProcesso },
          { rotulo: 'Solicitação', valor: formatarDataBR(e.solicitacao) },
          { rotulo: 'Nome do evento', valor: e.nomeEvento },
          { rotulo: 'Responsável', valor: e.responsavel },
          { rotulo: 'CPF/CNPJ', valor: ouTraco(e.cpfCnpj) },
        ],
      },
      {
        titulo: 'Local',
        itens: [
          { rotulo: 'Endereço', valor: e.endereco },
          { rotulo: 'Estrutura', valor: ouTraco(e.estrutura) },
          { rotulo: 'Bairro', valor: e.bairroTexto },
          { rotulo: 'Tipo de espaço', valor: e.tipoEspacoNome },
          { rotulo: 'Grande porte', valor: e.grandePorte ? 'Sim (público ≥ 500)' : 'Não' },
        ],
      },
      {
        titulo: 'Datas e horários',
        itens: [
          { rotulo: 'Datas', valor: e.datasTexto },
          { rotulo: 'Horário', valor: e.horarioTexto },
          {
            rotulo: 'Montagem',
            valor: e.montagem.informado
              ? dataHora(e.montagem.data, e.montagem.minutos)
              : `Igual ao início (${dataHora(e.montagem.data, e.montagem.minutos)})`,
          },
          {
            rotulo: 'Desmontagem',
            valor: e.desmontagem.informado
              ? dataHora(e.desmontagem.data, e.desmontagem.minutos)
              : `Igual ao término (${dataHora(e.desmontagem.data, e.desmontagem.minutos)})`,
          },
        ],
      },
      {
        titulo: 'Classificação',
        itens: [
          { rotulo: 'Natureza', valor: e.naturezaNome },
          {
            rotulo: 'Público estimado',
            valor: e.publicoEstimado === null ? '—' : e.publicoEstimado.toLocaleString('pt-BR'),
          },
          { rotulo: 'Interdição de via', valor: e.interdicaoVia ? 'Sim (via interditada)' : 'Não' },
          { rotulo: 'Observações', valor: ouTraco(e.observacoes) },
        ],
      },
      {
        titulo: 'Registro',
        itens: itensRegistro(),
      },
    ]
  })

  /** Auditoria visível: autoria (e-mail) e datas de criação/última edição. */
  function itensRegistro(): readonly ItemDetalhe[] {
    const a = autoria.value
    const criadoEm = a?.criadoEm ?? props.evento.auditoria.criadoEm
    const atualizadoEm = a?.atualizadoEm ?? props.evento.auditoria.atualizadoEm
    const itens: ItemDetalhe[] = [
      { rotulo: 'Criado por', valor: a?.criadoPorEmail ?? '—' },
      { rotulo: 'Criado em', valor: dataHoraDe(criadoEm) },
    ]
    if (atualizadoEm !== criadoEm) {
      itens.push(
        { rotulo: 'Última edição por', valor: a?.atualizadoPorEmail ?? '—' },
        { rotulo: 'Atualizado em', valor: dataHoraDe(atualizadoEm) },
      )
    } else {
      itens.push({ rotulo: 'Última edição', valor: 'Sem edições posteriores' })
    }
    return itens
  }

  function dataHoraDe(iso: string): string {
    const data = iso.slice(0, 10)
    if (data.length !== 10) return '—'
    const hora = iso.slice(11, 16)
    return `${formatarDataBR(data)}${hora.length === 5 ? ` às ${hora}` : ''}`
  }

  function pedirExclusao(): void {
    if (!podeEscrever.value) {
      erro.value = 'Perfil de leitura não pode excluir eventos.'
      return
    }
    if (!props.eAdmin) {
      erro.value = 'Somente administradores podem excluir eventos.'
      return
    }
    erro.value = ''
    confirmandoExclusao.value = true
  }

  function cancelarExclusao(): void {
    confirmandoExclusao.value = false
  }

  async function confirmarExclusao(): Promise<void> {
    if (!podeEscrever.value) {
      erro.value = 'Perfil de leitura não pode excluir eventos.'
      return
    }
    if (!props.eAdmin) {
      erro.value = 'Somente administradores podem excluir eventos.'
      return
    }
    if (excluindo.value) return
    excluindo.value = true
    erro.value = ''
    try {
      await excluirEvento(props.evento.id, auth.usuarioId)
      emit('excluido', 'Evento excluído.')
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Não foi possível excluir o evento.'
    } finally {
      excluindo.value = false
    }
  }

  function abrirExportacaoAlvara(): void {
    if (!podeEscrever.value) {
      erro.value = 'Perfil de leitura não pode exportar os documentos do processo.'
      return
    }
    if (!props.eAdmin) {
      erro.value = 'Somente administradores podem exportar os documentos do processo.'
      return
    }
    if (exportando.value !== null) return
    erro.value = ''
    erroAlvara.value = ''
    numeroAlvara.value = ''
    solicitandoNumeroAlvara.value = true
  }

  function cancelarExportacaoAlvara(): void {
    if (exportando.value === 'ALVARA') return
    solicitandoNumeroAlvara.value = false
    erroAlvara.value = ''
  }

  async function confirmarExportacaoAlvara(): Promise<void> {
    if (!podeEscrever.value) {
      erroAlvara.value = 'Perfil de leitura não pode exportar os documentos do processo.'
      return
    }
    if (!props.eAdmin) {
      erroAlvara.value = 'Somente administradores podem exportar os documentos do processo.'
      return
    }
    if (exportando.value !== null) return
    const numero = numeroAlvara.value.trim()
    const erroNumero = validarNumeroAlvara(numero)
    if (erroNumero !== null) {
      erroAlvara.value = erroNumero
      return
    }
    exportando.value = 'ALVARA'
    erroAlvara.value = ''
    erro.value = ''
    try {
      const [diretores, perfil] = await Promise.all([
        carregarDiretoresAlvara(),
        carregarMeuPerfil(auth.usuarioId),
      ])
      const documento = await gerarAlvara(
        props.evento,
        diretores,
        numero,
        perfil.identificadorDoc,
      )
      baixarDocumento(documento)
      registrarExportacaoDocumento(props.evento.id, auth.usuarioId, 'ALVARA')
      solicitandoNumeroAlvara.value = false
      numeroAlvara.value = ''
    } catch (e) {
      erroAlvara.value = e instanceof Error ? e.message : 'Não foi possível gerar o alvará.'
    } finally {
      exportando.value = null
    }
  }

  async function exportarDeclaracao(): Promise<void> {
    if (!podeEscrever.value) {
      erro.value = 'Perfil de leitura não pode exportar os documentos do processo.'
      return
    }
    if (!props.eAdmin) {
      erro.value = 'Somente administradores podem exportar os documentos do processo.'
      return
    }
    if (exportando.value !== null) return
    exportando.value = 'DECLARACAO'
    erro.value = ''
    try {
      const assinante = await carregarMeuPerfil(auth.usuarioId)
      const documento = await gerarDeclaracao(props.evento, assinante)
      baixarDocumento(documento)
      registrarExportacaoDocumento(props.evento.id, auth.usuarioId, 'DECLARACAO')
    } catch (e) {
      erro.value = e instanceof Error ? e.message : 'Não foi possível gerar a declaração.'
    } finally {
      exportando.value = null
    }
  }

  function editar(): void {
    if (!podeEscrever.value) {
      erro.value = 'Perfil de leitura não pode editar eventos.'
      return
    }
    emit('editar')
  }

  function fechar(): void {
    emit('fechar')
  }

  // -------------------------------------------------------------------------
  // Histórico de status (RF-4.5): quem, quando, anterior, novo e observação.
  // Recarrega quando o detalhe abre para outro evento ou após uma edição.
  // -------------------------------------------------------------------------

  const historico = ref<readonly ItemHistorico[]>([])
  const historicoCarregando = ref<boolean>(false)

  /** Autoria do registro (FRENTE 2): e-mails resolvidos pela RPC restrita. */
  async function carregarAutoriaDoEvento(): Promise<void> {
    try {
      autoria.value = await carregarAutoria(props.evento.id)
    } catch {
      // Informativo: sem autoria o bloco mostra as datas e "—" no e-mail.
      autoria.value = null
    }
  }

  async function carregarHistoricoDoEvento(): Promise<void> {
    historicoCarregando.value = true
    try {
      const registros = await carregarHistorico(props.evento.id)
      historico.value = registros.map((registro) => ({
        quando: dataHoraDe(registro.em),
        mudanca:
          registro.anterior.length === 0
            ? `criado como ${registro.novo}`
            : `de ${registro.anterior} para ${registro.novo}`,
        por: registro.porEmail ?? '—',
        observacao: registro.observacao !== null && registro.observacao.length > 0 ? registro.observacao : null,
      }))
    } catch {
      // O histórico é informativo: a falha não deve bloquear o detalhe.
      historico.value = []
    } finally {
      historicoCarregando.value = false
    }
  }

  // -------------------------------------------------------------------------
  // Indicador de conflito (RF-4.8): badge clicável no cabeçalho do detalhe,
  // baseado na detecção do mês da primeira data do evento (cache compartilhado
  // com o kanban e as outras telas).
  // -------------------------------------------------------------------------

  const conflito = ref<ConflitoDoDetalhe | null>(null)

  /** Meses que o evento ocupa, a partir dos blocos de datas (máx. 24). */
  function mesesDoEvento(): readonly { ano: number; mes: number }[] {
    const meses: { ano: number; mes: number }[] = []
    const vistos = new Set<string>()
    const adicionar = (data: string): void => {
      const chave = data.slice(0, 7)
      if (chave.length !== 7 || vistos.has(chave)) return
      vistos.add(chave)
      meses.push({ ano: Number(chave.slice(0, 4)), mes: Number(chave.slice(5, 7)) })
    }
    for (const bloco of props.evento.blocosDatas) {
      let data = bloco.inicio
      adicionar(data)
      let guardas = 0
      while (data < bloco.fim && guardas < 400 && meses.length < 24) {
        data = adicionarDias(data, 1)
        adicionar(data)
        guardas += 1
      }
    }
    return meses.sort((a, b) => a.ano - b.ano || a.mes - b.mes)
  }

  async function carregarConflito(): Promise<void> {
    conflito.value = null
    for (const { ano: anoMes, mes: mesMes } of mesesDoEvento()) {
      try {
        const grupos = await cacheConflitos.carregar(anoMes, mesMes)
        const encontrado = indiceDeConflitos(grupos).get(props.evento.id)
        if (encontrado !== undefined) {
          conflito.value = { conflito: encontrado, ano: anoMes, mes: mesMes }
          return
        }
      } catch {
        // Indicador informativo: falha em um mês não bloqueia os demais.
      }
    }
  }

  const rotuloConflito = computed<string>(() => {
    const c = conflito.value
    return c === null ? '' : ROTULOS_TIPO_CONFLITO[c.conflito.tipo] ?? ''
  })

  /** Classe do badge por tipo, como nas raias do kanban. */
  const classeConflito = computed<string>(() => {
    const c = conflito.value
    const sufixo = c === null ? 'atencao' : c.conflito.tipo.toLowerCase().replace('_', '-')
    return `detalhe__conflito detalhe__conflito--${sufixo}`
  })

  watch(
    () => props.evento.id,
    () => {
      autoria.value = null
      solicitandoNumeroAlvara.value = false
      numeroAlvara.value = ''
      erroAlvara.value = ''
      void carregarHistoricoDoEvento()
      void carregarAutoriaDoEvento()
      void carregarConflito()
      registrarAcessoEvento(props.evento.id, auth.usuarioId)
    },
    { immediate: true },
  )

  function abrirConflito(): void {
    const c = conflito.value
    if (c === null) return
    // Navegar para o kanban fecha o modal de detalhe, inclusive quando ele foi
    // aberto de dentro do próprio kanban (a rota não muda, só a query).
    emit('fechar')
    void router.push({
      path: '/kanban',
      query: {
        ano: String(c.ano),
        mes: String(c.mes),
        grupo: c.conflito.raiaId,
      },
    })
  }

  return {
    podeEscrever,
    secoes,
    ocorrencias,
    historico,
    historicoCarregando,
    conflito,
    rotuloConflito,
    classeConflito,
    abrirConflito,
    confirmandoExclusao,
    excluindo,
    exportando,
    solicitandoNumeroAlvara,
    numeroAlvara,
    erroAlvara,
    erro,
    pedirExclusao,
    cancelarExclusao,
    confirmarExclusao,
    abrirExportacaoAlvara,
    cancelarExportacaoAlvara,
    confirmarExportacaoAlvara,
    exportarDeclaracao,
    editar,
    fechar,
  }
}
