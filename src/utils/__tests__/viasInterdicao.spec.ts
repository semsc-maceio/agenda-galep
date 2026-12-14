import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import type { FeatureCollection, LineString } from 'geojson'
import {
  cacheVias,
  slugBairro,
  validarSlugBairro,
  urlViasBairro,
  urlIndiceVias,
  carregarViasBairro,
  carregarIndiceVias,
  criarControleGeracao,
  variantesChaveVia,
  montarSetLocaisInterditados,
  viaInterditada,
  filtrarViasInterditadas,
  bairrosDasVias,
  limparCacheVias,
  limparCacheIndiceVias,
} from '../viasInterdicao'
import type { FeicaoVia } from '../viasInterdicao'
import { COR_VIA_INTERDITADA, COR_VIA_INTERDITADA_ATIVA } from '../coresMapa'

// Mock do fetch global
const mockFetch = vi.fn()
global.fetch = mockFetch

// Helper para criar AbortSignal mockável
function criarSignal(): AbortSignal {
  const controller = new AbortController()
  return controller.signal
}

function criarSignalAbortado(): AbortSignal {
  const controller = new AbortController()
  controller.abort()
  return controller.signal
}

describe('viasInterdicao', () => {
  const bairrosCatalogo = new Set<string>([
    'CENTRO',
    'JARAGUÁ',
    'PONTAL DA BARRA',
    'TABULEIRO DOS MARTINS',
    'BARRO DURO',
  ])

  // GeoJSON de exemplo para testes
  const geoJsonExemplo: FeatureCollection<LineString> = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: [[-35.73, -9.66], [-35.74, -9.67]] },
        properties: { nome: 'AVENIDA DUQUE DE CAXIAS', chave: 'AVENIDA DUQUE DE CAXIAS 100' },
      },
      {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: [[-35.72, -9.65], [-35.71, -9.64]] },
        properties: { nome: 'RUA DO COMERCIO', chave: 'RUA DO COMERCIO 50' },
      },
    ],
  }

  beforeEach(() => {
    vi.clearAllMocks()
    cacheVias.clear()
    limparCacheVias()
    limparCacheIndiceVias()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('cores da interdição de via', () => {
    it('usa vermelho de bloqueio no traçado padrão', () => {
      expect(COR_VIA_INTERDITADA).toBe('#DC2626')
    })

    it('usa tom mais escuro no hover/destaque ativo', () => {
      expect(COR_VIA_INTERDITADA_ATIVA).toBe('#991B1B')
    })
  })

  describe('slugBairro', () => {
    it('normaliza chave com acentos e espaços', () => {
      expect(slugBairro('PONTAL DA BARRA')).toBe('pontal-da-barra')
      expect(slugBairro('TABULEIRO DOS MARTINS')).toBe('tabuleiro-dos-martins')
      expect(slugBairro('JARAGUÁ')).toBe('jaragua')
    })

    it('remove caracteres especiais', () => {
      expect(slugBairro('BAIRRO @#$%')).toBe('bairro')
      expect(slugBairro('  ESPAÇOS  ')).toBe('espacos')
    })

    it('rejeita string vazia ou nula', () => {
      expect(slugBairro('')).toBeNull()
      expect(slugBairro(null as unknown as string)).toBeNull()
      expect(slugBairro(undefined as unknown as string)).toBeNull()
    })

    it('retorna null para slug inválido (apenas hífens)', () => {
      expect(slugBairro('---')).toBeNull()
      expect(slugBairro('@#$')).toBeNull()
    })
  })

  describe('validarSlugBairro', () => {
    it('aceita slug válido do catálogo', () => {
      expect(validarSlugBairro('centro', bairrosCatalogo)).toBe(true)
      expect(validarSlugBairro('pontal-da-barra', bairrosCatalogo)).toBe(true)
      expect(validarSlugBairro('tabuleiro-dos-martins', bairrosCatalogo)).toBe(true)
    })

    it('rejeita slug com path traversal', () => {
      expect(validarSlugBairro('../etc/passwd', bairrosCatalogo)).toBe(false)
      expect(validarSlugBairro('../../outro', bairrosCatalogo)).toBe(false)
      expect(validarSlugBairro('centro/../outro', bairrosCatalogo)).toBe(false)
    })

    it('rejeita slug com caracteres inválidos', () => {
      expect(validarSlugBairro('centro@', bairrosCatalogo)).toBe(false)
      expect(validarSlugBairro('centro.', bairrosCatalogo)).toBe(false)
      expect(validarSlugBairro('centro!', bairrosCatalogo)).toBe(false)
    })

    it('rejeita slug vazio', () => {
      expect(validarSlugBairro('', bairrosCatalogo)).toBe(false)
    })

    it('rejeita slug de bairro inexistente no catálogo', () => {
      expect(validarSlugBairro('bairro-inexistente', bairrosCatalogo)).toBe(false)
    })
  })

  describe('urlViasBairro', () => {
    it('gera URL same-origin estrita', () => {
      expect(urlViasBairro('centro')).toBe('/geo/vias/centro.json')
      expect(urlViasBairro('pontal-da-barra')).toBe('/geo/vias/pontal-da-barra.json')
    })
  })

  describe('carregarIndiceVias', () => {
    it('carrega e cacheia o índice de vias', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ 'CICERO TOLEDO': ['JARAGUA'] }),
      })

      const indice = await carregarIndiceVias(criarSignal())

      expect(indice).toEqual({ 'CICERO TOLEDO': ['JARAGUA'] })
      expect(mockFetch).toHaveBeenCalledWith(urlIndiceVias(), {
        signal: expect.any(AbortSignal),
        credentials: 'same-origin',
      })

      const deNovo = await carregarIndiceVias(criarSignal())
      expect(deNovo).toBe(indice)
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    it('aceita ausência do índice sem quebrar o mapa e cacheia o 404', async () => {
      mockFetch.mockResolvedValueOnce({ ok: false, status: 404, statusText: 'Not Found' })

      await expect(carregarIndiceVias(criarSignal())).resolves.toBeNull()
      await expect(carregarIndiceVias(criarSignal())).resolves.toBeNull()
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    it('deduplica chamadas simultâneas do índice', async () => {
      let resolver!: (valor: unknown) => void
      const json = new Promise((resolve) => { resolver = resolve })
      mockFetch.mockReturnValueOnce({
        ok: true,
        status: 200,
        json: () => json,
      })

      const p1 = carregarIndiceVias(criarSignal())
      const p2 = carregarIndiceVias(criarSignal())
      expect(mockFetch).toHaveBeenCalledTimes(1)

      resolver({ OK: ['CENTRO'] })
      await expect(Promise.all([p1, p2])).resolves.toEqual([
        { OK: ['CENTRO'] },
        { OK: ['CENTRO'] },
      ])
    })

    it('ignora entradas inválidas', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ OK: ['CENTRO'], VAZIO: [], ERRADO: 'CENTRO' }),
      })

      await expect(carregarIndiceVias(criarSignal())).resolves.toEqual({ OK: ['CENTRO'] })
    })
  })

  describe('carregarViasBairro', () => {
    it('carrega e cacheia GeoJSON válido', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve(geoJsonExemplo),
      })

      const resultado = await carregarViasBairro('centro', criarSignal(), bairrosCatalogo)

      expect(resultado).toEqual(geoJsonExemplo)
      expect(cacheVias.get('centro')).toEqual(geoJsonExemplo)
      expect(mockFetch).toHaveBeenCalledWith('/geo/vias/centro.json', {
        signal: expect.any(AbortSignal),
        credentials: 'same-origin',
      })
    })

    it('deduplica requisições simultâneas para o mesmo bairro', async () => {
      let resolver!: (valor: unknown) => void
      const json = new Promise((resolve) => { resolver = resolve })
      mockFetch.mockReturnValueOnce({
        ok: true,
        status: 200,
        json: () => json,
      })

      const signal = criarSignal()
      const p1 = carregarViasBairro('centro', signal, bairrosCatalogo)
      const p2 = carregarViasBairro('centro', signal, bairrosCatalogo)

      expect(mockFetch).toHaveBeenCalledTimes(1)

      resolver(geoJsonExemplo)
      await expect(Promise.all([p1, p2])).resolves.toEqual([
        geoJsonExemplo,
        geoJsonExemplo,
      ])
    })

    it('não reaproveita requisição abortada por uma geração nova', async () => {
      let rejeitarPrimeira!: (erro: Error) => void
      const primeira = new Promise((_resolve, reject) => { rejeitarPrimeira = reject })
      mockFetch
        .mockReturnValueOnce(primeira)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: () => Promise.resolve(geoJsonExemplo),
        })

      const { novaGeracao } = criarControleGeracao()
      const signal1 = novaGeracao()
      const p1 = carregarViasBairro('centro', signal1, bairrosCatalogo)

      const signal2 = novaGeracao()
      const p2 = carregarViasBairro('centro', signal2, bairrosCatalogo)

      rejeitarPrimeira(new DOMException('Aborted', 'AbortError'))

      await expect(p1).resolves.toBeNull()
      await expect(p2).resolves.toEqual(geoJsonExemplo)
      expect(mockFetch).toHaveBeenCalledTimes(2)
    })

    it('cacheia null para 404 e não tenta novamente', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      })

      // 'centro' está no catálogo, então validarSlugBairro passa
      const resultado1 = await carregarViasBairro('centro', criarSignal(), bairrosCatalogo)
      expect(resultado1).toBeNull()
      expect(cacheVias.get('centro')).toBeNull()

      // Segunda chamada deve usar cache
      const resultado2 = await carregarViasBairro('centro', criarSignal(), bairrosCatalogo)
      expect(resultado2).toBeNull()
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    it('lança erro para status 5xx (não cacheia)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
      })

      await expect(carregarViasBairro('centro', criarSignal(), bairrosCatalogo)).rejects.toThrow()
      expect(cacheVias.get('centro')).toBeUndefined()
    })

    it('lança erro para GeoJSON inválido', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ type: 'Feature', features: [] }), // Não é FeatureCollection
      })

      await expect(carregarViasBairro('centro', criarSignal(), bairrosCatalogo)).rejects.toThrow('GeoJSON de vias inválido')
    })

    it('retorna null e não propaga AbortError', async () => {
      // Mock fetch que lança AbortError quando signal.aborted é true
      mockFetch.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'))

      const resultado = await carregarViasBairro('centro', criarSignalAbortado(), bairrosCatalogo)
      expect(resultado).toBeNull()
    })

    it('rejeita slug inválido antes do fetch', async () => {
      const resultado = await carregarViasBairro('../etc/passwd', criarSignal(), bairrosCatalogo)
      expect(resultado).toBeNull()
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('criarControleGeracao', () => {
    it('incrementa geracao a cada novaGeracao', () => {
      const { novaGeracao, sinalAtual } = criarControleGeracao()

      const sinal1 = novaGeracao()
      const sinal2 = novaGeracao()
      const sinal3 = sinalAtual() // não deve incrementar

      expect(sinal1).not.toBe(sinal2)
      expect(sinal2).toBe(sinal3)
    })

    it('aborta controlador anterior ao chamar novaGeracao', () => {
      const { novaGeracao } = criarControleGeracao()

      const sinal1 = novaGeracao()
      novaGeracao() // deve abortar o anterior
      expect(sinal1.aborted).toBe(true)
    })

    it('cancelar aborta controlador atual', () => {
      const { novaGeracao, cancelar: cancelarControlador } = criarControleGeracao()

      const sinal = novaGeracao()
      cancelarControlador()

      expect(sinal.aborted).toBe(true)
    })
  })

  describe('variantesChaveVia', () => {
    it('gera variantes: completa, sem número, apenas logradouro', () => {
      const variacoes = variantesChaveVia('AVENIDA DUQUE DE CAXIAS 100')

      expect(variacoes).toContain('AVENIDA DUQUE DE CAXIAS 100')
      expect(variacoes).toContain('AVENIDA DUQUE DE CAXIAS')
      expect(variacoes).toContain('DUQUE DE CAXIAS')
    })

    it('remove prefixos conhecidos (RUA, AVENIDA, etc.)', () => {
      const variacoes = variantesChaveVia('RUA DO COMERCIO 50')

      expect(variacoes).toContain('RUA DO COMERCIO 50')
      expect(variacoes).toContain('RUA DO COMERCIO')
      expect(variacoes).toContain('DO COMERCIO')
    })

    it('remove títulos e patentes iniciais', () => {
      expect(variantesChaveVia('AVENIDA DOUTOR ANTÔNIO GOUVEIA')).toContain('ANTONIO GOUVEIA')
      expect(variantesChaveVia('AVENIDA BRIGADEIRO EDUARDO GOMES DE BRITO')).toContain(
        'EDUARDO GOMES DE BRITO',
      )
    })

    it('remove descritores iniciais mantendo o nome do logradouro', () => {
      expect(variantesChaveVia('AVENIDA INDUSTRIAL CÍCERO TOLEDO')).toContain('CICERO TOLEDO')
    })

    it('remove conectivos iniciais para casar com a base que os omite', () => {
      expect(variantesChaveVia('RUA DO SOL')).toContain('SOL')
      expect(variantesChaveVia('RUA DA PAZ')).toContain('PAZ')
      expect(variantesChaveVia('AVENIDA DOS MARTINS')).toContain('MARTINS')
    })

    it('normaliza pontuação antes de comparar', () => {
      expect(variantesChaveVia('RUA SÃO JOÃO, 100')).toContain('RUA SAO JOAO 100')
      expect(variantesChaveVia('RUA SÃO JOÃO, 100')).toContain('SAO JOAO')
    })

    it('não duplica variantes', () => {
      const variacoes = variantesChaveVia('AVENIDA 123')
      const unicos = [...new Set(variacoes)]
      expect(variacoes.length).toBe(unicos.length)
    })

    it('retorna array vazio para string vazia', () => {
      expect(variantesChaveVia('')).toEqual([])
    })
  })

  describe('montarSetLocaisInterditados', () => {
    it('constrói Set com todas as variantes', () => {
      const locais = ['AVENIDA DUQUE DE CAXIAS 100', 'RUA DO COMERCIO 50']
      const set = montarSetLocaisInterditados(locais)

      expect(set.has('AVENIDA DUQUE DE CAXIAS 100')).toBe(true)
      expect(set.has('AVENIDA DUQUE DE CAXIAS')).toBe(true)
      expect(set.has('DUQUE DE CAXIAS')).toBe(true)
      expect(set.has('RUA DO COMERCIO 50')).toBe(true)
      expect(set.has('RUA DO COMERCIO')).toBe(true)
      expect(set.has('DO COMERCIO')).toBe(true)
    })

    it('ignora strings vazias', () => {
      const set = montarSetLocaisInterditados(['', 'AVENIDA A 1', ''])
      expect(set.size).toBeGreaterThan(0)
    })
  })

  describe('viaInterditada', () => {
    it('retorna true para chave exata no set', () => {
      const set = new Set(['AVENIDA DUQUE DE CAXIAS 100'])
      expect(viaInterditada('AVENIDA DUQUE DE CAXIAS 100', set)).toBe(true)
    })

    it('retorna true para variante sem número', () => {
      const set = new Set(['AVENIDA DUQUE DE CAXIAS'])
      expect(viaInterditada('AVENIDA DUQUE DE CAXIAS 100', set)).toBe(true)
    })

    it('retorna true para variante apenas logradouro', () => {
      const set = new Set(['DUQUE DE CAXIAS'])
      expect(viaInterditada('AVENIDA DUQUE DE CAXIAS 100', set)).toBe(true)
    })

    it('retorna false para chave não interditada', () => {
      const set = new Set(['OUTRA AVENIDA 100'])
      expect(viaInterditada('AVENIDA DUQUE DE CAXIAS 100', set)).toBe(false)
    })

    it('retorna false para string vazia', () => {
      const set = new Set(['ALGUMA COISA'])
      expect(viaInterditada('', set)).toBe(false)
    })

    it('lookup O(1): performance com muitas interdições', () => {
      const set = new Set<string>()
      for (let i = 0; i < 1000; i++) {
        set.add(`AVENIDA ${i}`)
      }

      const inicio = performance.now()
      for (let i = 0; i < 1000; i++) {
        viaInterditada(`AVENIDA ${i}`, set)
      }
      const fim = performance.now()

      // Deve ser muito rápido (menos de 50ms para 1000 lookups - tolerância CI)
      expect(fim - inicio).toBeLessThan(50)
    })
  })

  describe('filtrarViasInterditadas', () => {
    function via(nome: string, chave: string): FeicaoVia {
      return {
        type: 'Feature',
        properties: { nome, chave },
        geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] },
      }
    }

    it('mantém apenas a via interditada entre várias ruas', () => {
      const ruas = [
        via('FÉLIX BANDEIRA', 'FELIX BANDEIRA'),
        via('SÃO JOÃO', 'SAO JOAO'),
        via('DO COMÉRCIO', 'DO COMERCIO'),
      ]
      const set = montarSetLocaisInterditados(['RUA FELIX BANDEIRA'])

      const resultado = filtrarViasInterditadas(ruas, set)

      expect(resultado).toHaveLength(1)
      expect(resultado[0]?.properties?.chave).toBe('FELIX BANDEIRA')
    })

    it('compara pela chave normalizada, ignorando acentos do nome', () => {
      const ruas = [via('FÉLIX BANDEIRA', 'FELIX BANDEIRA')]
      const set = montarSetLocaisInterditados(['RUA FÉLIX BANDEIRA'])

      expect(filtrarViasInterditadas(ruas, set)).toHaveLength(1)
    })

    it('destaca via cujo nome na base omite o prefixo e o conectivo', () => {
      // Evento cadastrado como "RUA DO SOL", mas o GeoJSON do Centro guarda
      // apenas "SOL" (caso real da Rua do Sol).
      const ruas = [via('SOL', 'SOL'), via('OUTRA RUA', 'OUTRA RUA')]
      const set = montarSetLocaisInterditados(['RUA DO SOL'])

      const resultado = filtrarViasInterditadas(ruas, set)

      expect(resultado).toHaveLength(1)
      expect(resultado[0]?.properties?.chave).toBe('SOL')
    })

    it('retorna vazio quando nenhuma via casa', () => {
      const ruas = [via('SÃO JOÃO', 'SAO JOAO')]
      const set = montarSetLocaisInterditados(['RUA FELIX BANDEIRA'])

      expect(filtrarViasInterditadas(ruas, set)).toHaveLength(0)
    })

    it('ignora feições sem propriedades', () => {
      const semProps = {
        type: 'Feature',
        properties: null,
        geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] },
      } as unknown as FeicaoVia
      const set = montarSetLocaisInterditados(['RUA FELIX BANDEIRA'])

      expect(filtrarViasInterditadas([semProps], set)).toHaveLength(0)
    })

    it('destaca todas as ruas de um trajeto de corrida', () => {
      const ruas = [
        via('CÍCERO TOLEDO', 'CICERO TOLEDO'),
        via('ANTONIO GOUVEIA', 'ANTONIO GOUVEIA'),
        via('SILVIO CARLOS VIANA', 'SILVIO CARLOS VIANA'),
        via('ÁLVARO OTACÍLIO', 'ALVARO OTACILIO'),
        via('RUA FORA DO TRAJETO', 'RUA FORA DO TRAJETO'),
      ]
      const set = montarSetLocaisInterditados([
        'AVENIDA INDUSTRIAL CÍCERO TOLEDO',
        'AVENIDA DOUTOR ANTÔNIO GOUVEIA',
        'AVENIDA SILVIO CARLOS VIANA',
        'AVENIDA ÁLVARO OTACÍLIO',
      ])

      const resultado = filtrarViasInterditadas(ruas, set)

      expect(resultado.map((f) => f.properties?.chave)).toEqual([
        'CICERO TOLEDO',
        'ANTONIO GOUVEIA',
        'SILVIO CARLOS VIANA',
        'ALVARO OTACILIO',
      ])
    })
  })

  describe('bairrosDasVias', () => {
    it('encontra bairros de todas as ruas do trajeto, inclusive fora do texto do evento', () => {
      const indice = {
        'CICERO TOLEDO': ['JARAGUA'],
        'ANTONIO GOUVEIA': ['PAJUCARA'],
        'SILVIO CARLOS VIANA': ['PONTA VERDE'],
        'ALVARO OTACILIO': ['JATIUCA', 'PONTA VERDE'],
      }

      const bairros = bairrosDasVias(
        [
          'AVENIDA INDUSTRIAL CÍCERO TOLEDO',
          'AVENIDA DOUTOR ANTÔNIO GOUVEIA',
          'AVENIDA SILVIO CARLOS VIANA',
          'AVENIDA ÁLVARO OTACÍLIO',
        ],
        indice,
      )

      expect([...bairros].sort()).toEqual(['JARAGUA', 'JATIUCA', 'PAJUCARA', 'PONTA VERDE'])
    })
  })

  describe('limparCacheVias', () => {
    it('limpa cache e incrementa geração', () => {
      cacheVias.set('centro', geoJsonExemplo)
      expect(cacheVias.size).toBe(1)

      limparCacheVias()

      expect(cacheVias.size).toBe(0)
    })
  })

  describe('anti-stale: cancelamento de requisições obsoletas', () => {
    it('nova geração aborta requisições antigas', async () => {
      let rejectFetch: (reason: Error) => void
      const fetchPromise = new Promise((_resolve, reject) => {
        rejectFetch = reject
      })

      mockFetch.mockReturnValueOnce(fetchPromise)

      const { novaGeracao } = criarControleGeracao()
      const signal1 = novaGeracao()

      // Iniciar carregamento
      const promessaCarregamento = carregarViasBairro('centro', signal1, bairrosCatalogo)

      // Nova geração (filtro mudou) - isso deve abortar signal1
      novaGeracao()

      // Rejeitar fetch antigo simulando AbortError
      rejectFetch!(new DOMException('Aborted', 'AbortError'))

      // A primeira requisição deve ser abortada (retornar null)
      await expect(promessaCarregamento).resolves.toBeNull()
    })
  })
})