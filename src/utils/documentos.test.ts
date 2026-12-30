import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import type { DadosPessoais, DiretorAlvara } from '@/types/admin'
import type { Evento } from '@/types/evento'
import { criarModeloDocumento } from '@/test/fixtures/documentos'
import {
  TOKENS_ALVARA,
  TOKENS_DECLARACAO,
  cpfValido,
  formatarCpf,
  formatarDataLonga,
  formatarNumeroProcesso,
  montarDadosAlvara,
  montarDadosDeclaracao,
  nomeArquivoDocumento,
  normalizarCpf,
  normalizarIdentificadorDoc,
  numeroMeioProcesso,
  prepararXmlAlvara,
  prepararXmlDeclaracao,
  substituirPlaceholders,
  ultimaDataEvento,
  validarAssinante,
  validarDiretoresAlvara,
  validarIdentificadorDoc,
  validarNumeroAlvara,
} from './documentos'

function eventoTeste(alteracoes: Partial<Evento> = {}): Evento {
  return {
    id: 'e1',
    numeroProcesso: '13000.124543.2026',
    solicitacao: '2026-12-01',
    nomeEvento: 'FESTA DA CIDADE',
    responsavel: 'JOÃO DA SILVA',
    cpfCnpj: '123.456.789-01',
    endereco: 'AVENIDA DUQUE DE CAXIAS, 100',
    estrutura: 'PALCO E TENDAS',
    bairroTexto: 'CENTRO',
    bairroNome: 'CENTRO',
    bairroId: null,
    montagemTexto: '',
    montagem: { texto: '', informado: false, data: '2026-12-29', minutos: 480 },
    datasTexto: '29/12/2026 A 30/12/2026',
    blocosDatas: [
      { tipo: 'INTERVALO', inicio: '2026-12-29', fim: '2026-12-30' },
    ],
    horarioTexto: '16:00 ÀS 22:00',
    horarioPadrao: null,
    excecoesHorario: [],
    desmontagemTexto: '',
    desmontagem: { texto: '', informado: false, data: '2026-12-30', minutos: 1320 },
    naturezaId: 'n1',
    naturezaNome: 'SHOW',
    tipoEspacoNome: 'PRAÇA PÚBLICA',
    publicoEstimado: 1500,
    status: 'AUTORIZADO',
    observacoes: '',
    tipoEspacoId: null,
    localChave: '',
    grandePorte: true,
    buscaTexto: '',
    primeiraData: '2026-12-29',
    auditoria: {
      criadoPor: '',
      criadoEm: '2026-12-01T10:00:00Z',
      atualizadoPor: '',
      atualizadoEm: '2026-12-01T10:00:00Z',
    },
    interdicaoVia: false,
    ...alteracoes,
  }
}

const DIRETORES: readonly DiretorAlvara[] = [
  { ordem: 1, nome: 'MARIANA CALDAS TORRES', cargo: 'Gerente Técnica', matricula: '983004-9' },
  { ordem: 2, nome: 'DAYSE RAYANNE LORENTINO RAMOS', cargo: 'Diretora', matricula: '990159-0' },
  { ordem: 3, nome: 'ANA KARLA FERREIRA SOARES TENÓRIO', cargo: 'Coordenadora', matricula: '982995-4' },
  { ordem: 4, nome: 'MARCOS ANDRÉ DA SILVA', cargo: 'Subsecretário', matricula: '982968-7' },
]

const ASSINANTE: DadosPessoais = {
  nomeCompleto: 'JOANA MARIA DE SOUZA',
  cpf: '12345678901',
  identificadorDoc: 'JH',
}

describe('documentos: utilidades', () => {
  it('normaliza e formata CPF', () => {
    expect(normalizarCpf('123.456.789-01')).toBe('12345678901')
    expect(formatarCpf('12345678901')).toBe('123.456.789-01')
    expect(formatarCpf('123')).toBe('123')
    expect(cpfValido('12345678901')).toBe(true)
    expect(cpfValido('123')).toBe(false)
  })

  it('normaliza, valida e extrai o número central do processo', () => {
    expect(normalizarIdentificadorDoc(' jh-01 ')).toBe('JH01')
    expect(validarIdentificadorDoc('JH01')).toBeNull()
    expect(validarIdentificadorDoc('')).toBeNull()
    expect(validarIdentificadorDoc('', true)).toContain('identificador')
    expect(validarIdentificadorDoc('ABCDEF')).toContain('máximo 5')
    expect(numeroMeioProcesso('13000/133511/2026')).toBe('133511')
    expect(numeroMeioProcesso('13000.124543.2026')).toBe('124543')
    expect(numeroMeioProcesso('SEMSC 9/2026')).toBe('9')
    expect(numeroMeioProcesso('31/2026')).toBe('31')
    expect(numeroMeioProcesso('')).toBe('')
    expect(formatarNumeroProcesso('13000/134014/2026')).toBe('13000.134014.2026')
    expect(formatarNumeroProcesso(' 13000.134014.2026 ')).toBe('13000.134014.2026')
  })

  it('formata a data por extenso em pt-BR', () => {
    expect(formatarDataLonga('2026-12-29')).toBe('29 de Dezembro de 2026')
    expect(formatarDataLonga('2027-01-05')).toBe('05 de Janeiro de 2027')
  })

  it('escolhe a última data do evento, priorizando a desmontagem informada', () => {
    expect(ultimaDataEvento(eventoTeste())).toBe('2026-12-30')
    expect(
      ultimaDataEvento(
        eventoTeste({
          blocosDatas: [{ tipo: 'UNICA', inicio: '2026-12-29', fim: '2026-12-29' }],
          desmontagemTexto: '02/01/2027',
          desmontagem: { texto: '02/01/2027', informado: true, data: '2027-01-02', minutos: 0 },
        }),
      ),
    ).toBe('2027-01-02')
    expect(
      ultimaDataEvento(
        eventoTeste({
          datasTexto: '29/12/2026, DESMONTAGEM 31/12/2026',
          blocosDatas: [{ tipo: 'UNICA', inicio: '2026-12-29', fim: '2026-12-29' }],
          desmontagem: { texto: '', informado: false, data: '2026-12-29', minutos: 0 },
        }),
      ),
    ).toBe('2026-12-31')
    expect(
      ultimaDataEvento(
        eventoTeste({
          blocosDatas: [],
          desmontagem: { texto: '', informado: false, data: '', minutos: 0 },
          primeiraData: '2026-12-29',
        }),
      ),
    ).toBe('2026-12-29')
  })
})

describe('documentos: dados dos marcadores', () => {
  it('monta todos os marcadores do alvará', () => {
    const dados = montarDadosAlvara(
      eventoTeste(),
      DIRETORES,
      '13000/125494',
      'JH',
      '2026-12-29',
    )
    for (const token of TOKENS_ALVARA) {
      expect(dados[token], token).toBeTypeOf('string')
    }
    expect(dados.ALVARA_NUMERO).toBe('13000/125494/2026')
    expect(dados.IDENTIFICADOR_DOC).toBe('JH')
    expect(dados.PROCESSO).toBe('13000.124543.2026')
    expect(dados.EVENTO).toBe('FESTA DA CIDADE')
    expect(dados.RESPONSAVEL).toBe('JOÃO DA SILVA')
    expect(dados.CPF_CNPJ).toBe('123.456.789-01')
    expect(dados.ESTRUTURA).toBe('PALCO E TENDAS')
    expect(dados.LOCAL).toBe('AVENIDA DUQUE DE CAXIAS, 100 - CENTRO')
    expect(dados.NATUREZA).toBe('SHOW')
    expect(dados.PUBLICO).toBe('1.500')
    expect(dados.DATA_EMISSAO).toBe('29/12/2026')
    expect(dados.VALIDO_ATE).toBe('30/12/2026')
    expect(dados.DATA_HORARIO).toBe('29/12/2026 A 30/12/2026 16:00 ÀS 22:00')
    expect(dados.ASSINATURA_3_NOME).toBe('ANA KARLA FERREIRA SOARES TENÓRIO')
    expect(dados.ASSINATURA_4_MATRICULA).toBe('982968-7')
  })

  it('usa a data de desmontagem como validade do alvará', () => {
    const dados = montarDadosAlvara(
      eventoTeste({
        desmontagemTexto: '31/12/2026',
        desmontagem: { texto: '31/12/2026', informado: true, data: '2026-12-31', minutos: 1320 },
      }),
      DIRETORES,
      '1520',
      'JH',
      '2026-12-29',
    )
    expect(dados.VALIDO_ATE).toBe('31/12/2026')
  })

  it('exibe o número do processo com pontos nos dois documentos', () => {
    const comBarras = eventoTeste({ numeroProcesso: '13000/134014/2026' })
    expect(
      montarDadosAlvara(comBarras, DIRETORES, '1520', 'JH', '2026-12-29').PROCESSO,
    ).toBe('13000.134014.2026')
    expect(
      montarDadosDeclaracao(comBarras, ASSINANTE, '2026-12-29').PROCESSO,
    ).toBe('13000.134014.2026')
  })

  it('acrescenta o ano vigente ao número do alvará sem duplicar', () => {
    const dados = montarDadosAlvara(eventoTeste(), DIRETORES, '1458', 'JH', '2031-02-10')
    expect(dados.ALVARA_NUMERO).toBe('1458/2031')
    const jaComAno = montarDadosAlvara(eventoTeste(), DIRETORES, '1458/2025', 'JH', '2031-02-10')
    expect(jaComAno.ALVARA_NUMERO).toBe('1458/2031')
  })

  it('mantém a data do alvará e o assinante da declaração a partir do usuário', () => {
    const dados = montarDadosDeclaracao(eventoTeste(), ASSINANTE, '2026-12-29')
    for (const token of TOKENS_DECLARACAO) {
      expect(dados[token], token).toBeTypeOf('string')
    }
    expect(dados.IDENTIFICADOR_DOC).toBe('JH')
    expect(dados.NUMERO_PROCESSO_MEIO).toBe('124543')
    expect(dados.CPF_CNPJ).toBe('123.456.789-01')
    expect(dados.ESTRUTURA).toBe('PALCO E TENDAS')
    expect(dados.DATA_ABERTURA).toBe('01/12/2026')
    expect(dados.DATA_EMISSAO).toBe('29/12/2026')
    expect(dados.DATA_LONGA).toBe('29 de Dezembro de 2026')
    expect(dados.ASSINANTE_NOME).toBe('JOANA MARIA DE SOUZA')
    expect(dados.ASSINANTE_CPF).toBe('CPF: 123.456.789-01')
  })

  it('valida os quatro diretores e o assinante', () => {
    expect(validarDiretoresAlvara(DIRETORES)).toBeNull()
    expect(validarNumeroAlvara('13000/125494/2026')).toBeNull()
    expect(validarNumeroAlvara('  ')).toBe('Informe o número do alvará.')
    expect(validarDiretoresAlvara(DIRETORES.slice(0, 3))).toContain('quatro diretores')
    expect(
      validarDiretoresAlvara([
        { ordem: 1, nome: '', cargo: 'Cargo', matricula: '1' },
        ...DIRETORES.slice(1),
      ]),
    ).toContain('nome, cargo e matrícula')
    expect(validarAssinante(ASSINANTE)).toBeNull()
    expect(
      validarAssinante({ ...ASSINANTE, nomeCompleto: '' }),
    ).toContain('nome completo')
    expect(validarAssinante({ ...ASSINANTE, cpf: '123' })).toContain('CPF válido')
    expect(validarAssinante({ ...ASSINANTE, identificadorDoc: '' })).toContain('identificador')
  })
})

describe('documentos: substituição no XML', () => {
  it('escapa os valores para XML e falha em marcador desconhecido', () => {
    const xml = substituirPlaceholders('<w:t>{{A}} e {{B}}</w:t>', {
      A: 'A & B <C> "D" \'E\'',
      B: 'ok',
    })
    expect(xml).toBe('<w:t>A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos; e ok</w:t>')
    expect(() => substituirPlaceholders('[{{DESCONHECIDO}}]', {})).toThrow(
      'Marcador sem valor no modelo: DESCONHECIDO',
    )
  })

  it('transforma o título antigo do alvará no padrão institucional', () => {
    const xml = '<w:t>ALVARÁ {{IDENTIFICADOR_DOC}} - {{ALVARA_NUMERO}}</w:t>'
    expect(prepararXmlAlvara(xml, '30/12/2026')).toBe(
      '<w:t>ALVARÁ DE AUTORIZAÇÃO Nº{{ALVARA_NUMERO}}</w:t>',
    )
  })

  it('deixa a data da assinatura do termo com dia e mês em branco', () => {
    const xml =
      '<w:t>      ___________________________________________                                                        {{DATA_EMISSAO}}</w:t>'
    expect(prepararXmlAlvara(xml, '29/12/2026')).toBe(
      '<w:t>      ___________________________________________                                                        ____/____/2026</w:t>',
    )
  })

  it('transforma a declaração no padrão institucional', () => {
    const xml = [
      '<w:t>DECLARAÇÃO {{IDENTIFICADOR_DOC}} - {{NUMERO_PROCESSO_MEIO}}</w:t>',
      '<w:t>Maceió/AL, {{DATA_LONGA}}.</w:t>',
      '<w:t>Recebido em: {{DATA_EMISSAO}}</w:t>',
    ].join('')
    expect(prepararXmlDeclaracao(xml, '30/12/2026')).toBe(
      [
        '<w:t>DECLARAÇÃO</w:t>',
        '<w:t>Maceió/AL, ____/____/2026.</w:t>',
        '<w:t>Recebido em: {{DATA_EMISSAO}}</w:t>',
      ].join(''),
    )
  })

  it('gera nomes de arquivo com identificador e numeração institucional', () => {
    expect(
      nomeArquivoDocumento('ALVARA', eventoTeste(), 'JH', '1520'),
    ).toBe('ALVARÁ JH N°1520 - 124543/2026.docx')
    expect(
      nomeArquivoDocumento('ALVARA', eventoTeste(), 'JH', '1520/2025'),
    ).toBe('ALVARÁ JH N°1520 - 124543/2026.docx')
    expect(nomeArquivoDocumento('DECLARACAO', eventoTeste(), 'JH')).toBe(
      'DECLARAÇÃO JH - 124543.docx',
    )
    expect(
      nomeArquivoDocumento(
        'DECLARACAO',
        eventoTeste({ numeroProcesso: '13000/133511/2026' }),
        'JH',
      ),
    ).toBe('DECLARAÇÃO JH - 133511.docx')
  })
})

describe('documentos: modelos .docx', () => {
  const casos = [
    { tipo: 'ALVARA', tokens: TOKENS_ALVARA },
    { tipo: 'DECLARACAO', tokens: TOKENS_DECLARACAO },
  ] as const

  for (const caso of casos) {
    it(`substitui todos os marcadores do modelo sintético de ${caso.tipo.toLowerCase()}`, async () => {
      const bytes = await criarModeloDocumento(caso.tipo)
      const zip = await JSZip.loadAsync(bytes)
      const xml = await zip.file('word/document.xml')?.async('string')
      expect(xml).toBeDefined()
      const encontrados = [
        ...new Set([...(xml ?? '').matchAll(/\{\{([A-Z0-9_]+)\}\}/gu)].map((m) => m[1])),
      ].sort()
      expect(encontrados).toEqual([...caso.tokens].sort())

      const valores = Object.fromEntries(caso.tokens.map((token) => [token, 'valor de teste']))
      const preenchido = substituirPlaceholders(xml ?? '', valores)
      expect(preenchido).not.toMatch(/\{\{[A-Z0-9_]+\}\}/u)
      expect(preenchido).toContain('valor de teste')
    })
  }
})
