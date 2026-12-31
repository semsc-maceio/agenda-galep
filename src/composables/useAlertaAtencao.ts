import { onScopeDispose, ref, type Ref } from 'vue'
import { useRouter } from 'vue-router'
import { useCacheConflitosStore } from '@/stores/cacheConflitos'
import { carregarDashboard } from '@/services/dashboard'
import type { FiltrosDashboard } from '@/types/dashboard'
import type { GrupoConflito } from '@/types/conflito'
import type { DataISO } from '@/types/tempo'
import {
  adicionarDias,
  diasDesdeEpoca,
  hojeMaceio,
} from '@/utils/datas'
import {
  eventosEmConflitoNaJanela,
  montarResumoAlerta,
  resumirConflitosAtivos,
  type NivelAlertaAtencao,
  type ResumoAlertaAtencao,
} from '@/utils/alertaAtencao'

/**
 * Toast de atenção operacional: conflitos ativos (mesma detecção/cache do
 * kanban) + pendentes dos próximos 7 dias (mesma RPC do dashboard).
 * O sessionStorage guarda o instante de expiração para reaparecer no máximo
 * uma vez por hora, mesmo após recarregar a página.
 */

const CHAVE_SESSAO = 'agenda:alerta-atencao:exibido'
const INTERVALO_REEXIBICAO_MS = 60 * 60 * 1000
const DURACAO_AUTO_FECHAMENTO_MS = 10_000
const MINUTOS_POR_DIA = 1440

const FILTROS_NEUTROS: FiltrosDashboard = {
  ano: null,
  mes: null,
  dataInicio: null,
  dataFim: null,
  bairros: [],
  status: '',
  naturezaId: '',
  apenasInterdicao: false,
  apenasGrandePorte: false,
}

function jaExibido(): boolean {
  try {
    const valor = sessionStorage.getItem(CHAVE_SESSAO)
    if (valor === null) return false
    const expiraEm = Number(valor)
    if (Number.isFinite(expiraEm) && Date.now() < expiraEm) return true
    sessionStorage.removeItem(CHAVE_SESSAO)
    return false
  } catch {
    return false
  }
}

function marcarExibido(): void {
  try {
    sessionStorage.setItem(CHAVE_SESSAO, String(Date.now() + INTERVALO_REEXIBICAO_MS))
  } catch {
    // Sem sessionStorage o toast continua funcional por carga.
  }
}

function mesesDaJanela(inicio: DataISO, fimInclusivo: DataISO): readonly { ano: number; mes: number }[] {
  let ano = Number(inicio.slice(0, 4))
  let mes = Number(inicio.slice(5, 7))
  const anoFim = Number(fimInclusivo.slice(0, 4))
  const mesFim = Number(fimInclusivo.slice(5, 7))
  const meses: { ano: number; mes: number }[] = []
  while (ano < anoFim || (ano === anoFim && mes <= mesFim)) {
    meses.push({ ano, mes })
    mes += 1
    if (mes > 12) {
      mes = 1
      ano += 1
    }
  }
  return meses
}

export interface AlertaAtencaoApi {
  readonly visivel: Ref<boolean>
  readonly resumo: Ref<ResumoAlertaAtencao | null>
  readonly nivel: Ref<NivelAlertaAtencao | null>
  fechar(): void
  pausarAutoFechamento(): void
  retomarAutoFechamento(): void
  verConflitos(): void
  verProximos(): void
}

export function useAlertaAtencao(): AlertaAtencaoApi {
  const router = useRouter()
  const cacheConflitos = useCacheConflitosStore()

  const visivel = ref(false)
  const resumo = ref<ResumoAlertaAtencao | null>(null)
  const nivel = ref<NivelAlertaAtencao | null>(null)

  let ativo = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let restanteMs = DURACAO_AUTO_FECHAMENTO_MS
  let iniciadoEm = 0

  function limparTimer(): void {
    if (timer !== undefined) {
      clearTimeout(timer)
      timer = undefined
    }
  }

  function agendarFechamento(): void {
    if (!ativo || !visivel.value || timer !== undefined || restanteMs <= 0) return
    iniciadoEm = Date.now()
    timer = setTimeout(() => {
      timer = undefined
      fechar()
    }, restanteMs)
  }

  function pausarAutoFechamento(): void {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    restanteMs = Math.max(0, restanteMs - (Date.now() - iniciadoEm))
  }

  function retomarAutoFechamento(): void {
    if (visivel.value) agendarFechamento()
  }

  function fechar(): void {
    limparTimer()
    visivel.value = false
    restanteMs = 0
  }

  async function carregar(): Promise<void> {
    if (jaExibido()) return
    const hoje = hojeMaceio()
    const fimInclusivo = adicionarDias(hoje, 6)
    const meses = mesesDaJanela(hoje, fimInclusivo)

    try {
      const [gruposPorMes, dashboard] = await Promise.all([
        Promise.all(meses.map(({ ano, mes }) => cacheConflitos.carregar(ano, mes))),
        carregarDashboard(FILTROS_NEUTROS),
      ])
      if (!ativo) return

      // Conflitos ativos: visão do mês corrente, igual ao kanban ao abrir.
      const gruposMesAtual: readonly GrupoConflito[] = gruposPorMes[0] ?? []
      const conflitos = resumirConflitosAtivos(gruposMesAtual)

      // Próximos 7 dias: [hoje, hoje + 7), mesma janela do cartão do dashboard.
      const gruposJanela: readonly GrupoConflito[] = gruposPorMes.flat()
      const inicioJanela = diasDesdeEpoca(hoje) * MINUTOS_POR_DIA
      const fimJanela = diasDesdeEpoca(adicionarDias(hoje, 7)) * MINUTOS_POR_DIA
      const eventosConflito = eventosEmConflitoNaJanela(gruposJanela, inicioJanela, fimJanela)
      let conflitos7Pendentes = 0
      let conflitos7Autorizados = 0
      for (const status of eventosConflito.values()) {
        if (status === 'PENDENTE') conflitos7Pendentes += 1
        else if (status === 'AUTORIZADO') conflitos7Autorizados += 1
      }

      const pendentes7Dias =
        dashboard.proximos7Dias.porStatus.find((linha) => linha.status === 'PENDENTE')?.total ?? 0

      const resultado = montarResumoAlerta({
        conflitos,
        pendentes7Dias,
        conflitos7Pendentes,
        conflitos7Autorizados,
      })
      resumo.value = resultado
      nivel.value = resultado.nivel
      if (resultado.nivel === null) return

      marcarExibido()
      visivel.value = true
      restanteMs = DURACAO_AUTO_FECHAMENTO_MS
      agendarFechamento()
    } catch {
      // Aviso auxiliar: falha de rede não deve exibir toast incorreto na tela.
    }
  }

  function verConflitos(): void {
    fechar()
    void router.push('/kanban')
  }

  function verProximos(): void {
    const pendentes = resumo.value?.pendentes7Dias ?? 0
    fechar()
    void router.push({
      path: '/dashboard',
      query: pendentes > 0 ? { status: 'PENDENTE' } : {},
    })
  }

  onScopeDispose(() => {
    ativo = false
    limparTimer()
  })

  void carregar()

  return {
    visivel,
    resumo,
    nivel,
    fechar,
    pausarAutoFechamento,
    retomarAutoFechamento,
    verConflitos,
    verProximos,
  }
}
