import { describe, expect, it } from 'vitest'
import {
  mapearCabecalho,
  validarLinhas,
  type CatalogosImportacao,
} from './importacao'

const CABECALHO = [
  'Nº PROCESSO', 'SOLICITAÇÃO', 'NOME DO EVENTO', 'RESPONSAVEL', 'ENDEREÇO',
  'BAIRRO', 'MONTAGEM', 'DATA', 'HORARIO', 'DESMONTAGEM', 'NATUREZA',
  'PUBLICO ESTIMADO', 'STATUS', 'OBSERVAÇÕES',
]

const catalogos: CatalogosImportacao = {
  naturezas: [
    { id: 'n1', nome: 'FESTIVAL', situacao: 'ATIVA' },
    { id: 'n2', nome: 'FEIRA', situacao: 'ATIVA' },
    { id: 'n3', nome: 'CAPELINHA', situacao: 'ATIVA' },
  ],
  bairros: [
    { id: 'b1', nome: 'PONTA VERDE', chave: 'PONTA VERDE', apelidos: [], poligonoVinculado: true },
    { id: 'b2', nome: 'JATIÚCA', chave: 'JATIUCA', apelidos: ['JATIUCA'], poligonoVinculado: true },
  ],
}

const linhasValidas = [
  ['2026-001', '01/11/2026', 'FESTIVAL DE INVERNO', 'JOAO SILVA', 'Av. Duque de Caxias, 100', 'Ponta Verde', '', '07/11/2026, 14/11/2026 E 21/11/2026', '18:00 ÀS 22:00', '', 'Festival', '1.500', 'AUTORIZADO', 'Com sonorização'],
  ['2026-002', '02/11/2026', 'FEIRA DO LIVRO', 'MARIA SANTOS', 'Escola Municipal X, Rua Y', 'JATIUCA', '', '12/11/2026', '09:00 ÀS 17:00', '18:00', 'Feira', '300', 'PENDENTE', ''],
]

describe('mapearCabecalho', () => {
  it('reconhece as 13 colunas e observações, ignorando caixa e acentos', () => {
    const m = mapearCabecalho(CABECALHO)
    expect(m).toEqual([
      'NUMERO_PROCESSO', 'SOLICITACAO', 'NOME_EVENTO', 'RESPONSAVEL', 'ENDERECO',
      'BAIRRO', 'MONTAGEM', 'DATA', 'HORARIO', 'DESMONTAGEM', 'NATUREZA',
      'PUBLICO_ESTIMADO', 'STATUS', 'OBSERVACOES',
    ])
  })

  it('marca coluna não reconhecida como null (para o mapeamento manual)', () => {
    expect(mapearCabecalho(['Nº PROCESSO', 'COLUNA ESTRANHA'])[1]).toBeNull()
  })

  it('reconhece "N° PROCESSO" com grau (U+00B0) da planilha real', () => {
    const m = mapearCabecalho([...CABECALHO, 'N° PROCESSO'])
    expect(m[0]).toBe('NUMERO_PROCESSO')
    expect(m[14]).toBe('NUMERO_PROCESSO')
  })

  it('reconhece os cabeçalhos com underscore do CSV exportado', () => {
    const m = mapearCabecalho([
      'NUMERO_PROCESSO',
      'SOLICITACAO',
      'NOME_EVENTO',
      'RESPONSAVEL',
      'ENDERECO',
      'BAIRRO',
      'MONTAGEM',
      'DATA',
      'HORARIO',
      'DESMONTAGEM',
      'NATUREZA',
      'PUBLICO_ESTIMADO',
      'STATUS',
      'OBSERVACOES',
    ])
    expect(m).toEqual([
      'NUMERO_PROCESSO', 'SOLICITACAO', 'NOME_EVENTO', 'RESPONSAVEL', 'ENDERECO',
      'BAIRRO', 'MONTAGEM', 'DATA', 'HORARIO', 'DESMONTAGEM', 'NATUREZA',
      'PUBLICO_ESTIMADO', 'STATUS', 'OBSERVACOES',
    ])
  })
})

describe('validarLinhas', () => {
  it('valida linhas corretas e produz registros prontos', () => {
    const m = mapearCabecalho(CABECALHO)
    const r = validarLinhas(linhasValidas, m, catalogos, new Set())
    expect(r.erros).toHaveLength(0)
    expect(r.validas).toHaveLength(2)
    const registro = r.validas[0]?.registro
    expect(registro?.nome_evento).toBe('FESTIVAL DE INVERNO')
    expect(registro?.publico_estimado).toBe(1500)
    expect(registro?.bairro_id).toBe('b1')
    expect(registro?.status).toBe('AUTORIZADO')
    expect(registro?.solicitacao).toBe('2026-11-01')
  })

  it('aceita agendamento da Capelinha convertido para evento importável', () => {
    const linha = [
      'CAPELINHA-SEM-PROCESSO-2026-20261207-L20-C3',
      '07/12/2026',
      'AGENDAMENTO CAPELINHA DO JARAGUÁ',
      'NÃO INFORMADO',
      'CAPELINHA DO JARAGUÁ',
      'JARAGUÁ',
      '',
      '07/12/2026, 08/12/2026',
      '16:00 AS 18:00; 08/12/2026: 10:00 AS 12:00',
      '',
      'CAPELINHA',
      '',
      'PENDENTE',
      'DATA DE SOLICITAÇÃO PROVISÓRIA',
    ]

    const resultado = validarLinhas([linha], mapearCabecalho(CABECALHO), catalogos, new Set())

    expect(resultado.erros).toHaveLength(0)
    expect(resultado.validas[0]?.registro.natureza_id).toBe('n3')
    expect(resultado.validas[0]?.registro.status).toBe('PENDENTE')
  })

  it('bairro reconhecido por apelido sem acento', () => {
    const r = validarLinhas(linhasValidas, mapearCabecalho(CABECALHO), catalogos, new Set())
    expect(r.validas[1]?.registro.bairro_id).toBe('b2')
  })

  it('aceita trajeto com vários bairros separados por vírgula', () => {
    const linha = [...(linhasValidas[0] ?? [])]
    linha[0] = '2026-099'
    linha[5] = 'Ponta Verde, Jatiúca'

    const r = validarLinhas([linha], mapearCabecalho(CABECALHO), catalogos, new Set())

    expect(r.erros).toHaveLength(0)
    expect(r.validas[0]?.registro.bairro_id).toBeNull()
    expect(r.validas[0]?.registro.bairro_texto).toBe('PONTA VERDE, JATIÚCA')
    expect(r.bairrosDesconhecidos).toHaveLength(0)
  })

  it('rejeita processo duplicado no arquivo e já cadastrado', () => {
    const m = mapearCabecalho(CABECALHO)
    const duplicadas: readonly (readonly string[])[] = [
      linhasValidas[0] ?? [],
      linhasValidas[0] ?? [],
      ['2026-001', '01/11/2026', 'OUTRO EVENTO', 'JOAO SILVA', 'Av. X, 1', 'Ponta Verde', '', '07/11/2026', '18:00 ÀS 22:00', '', 'Festival', '100', 'PENDENTE', ''],
    ]
    const r = validarLinhas(duplicadas, m, catalogos, new Set(['2026-001']))
    const motivos = r.erros.map((e) => e.motivo)
    expect(motivos).toContain('Processo repetido no arquivo.')
    expect(motivos).toContain('Processo já cadastrado.')
  })

  it('rejeita data inválida sem derrubar as demais linhas', () => {
    const m = mapearCabecalho(CABECALHO)
    const comErro = [...linhasValidas]
    comErro[1] = [...(linhasValidas[1] ?? [])]
    comErro[1][7] = '32/13/2026'
    const r = validarLinhas(comErro, m, catalogos, new Set())
    expect(r.erros.some((e) => e.linha === 3 && e.coluna === 'DATA')).toBe(true)
    expect(r.validas).toHaveLength(1)
  })

  it('rejeita ano com dois dígitos', () => {
    const m = mapearCabecalho(CABECALHO)
    const comErro = [...linhasValidas]
    comErro[0] = [...(linhasValidas[0] ?? [])]
    comErro[0][7] = '07/11/26'
    const r = validarLinhas(comErro, m, catalogos, new Set())
    expect(r.erros.some((e) => e.coluna === 'DATA' && e.motivo.includes('inválida'))).toBe(true)
  })

  it('lista naturezas e bairros desconhecidos para resolução', () => {
    const m = mapearCabecalho(CABECALHO)
    const comErro = [...linhasValidas]
    comErro[0] = [...(linhasValidas[0] ?? [])]
    comErro[0][10] = 'CORTEJO'
    comErro[0][5] = 'BAIRRO NOVO'
    const r = validarLinhas(comErro, m, catalogos, new Set())
    expect(r.naturezasDesconhecidas).toEqual(['CORTEJO'])
    expect(r.bairrosDesconhecidos).toEqual(['BAIRRO NOVO'])
    // A linha não vai para as válidas até a resolução.
    expect(r.validas).toHaveLength(1)
  })

  it('montagem posterior ao início é erro (data e hora explícitas)', () => {
    const m = mapearCabecalho(CABECALHO)
    const comErro = [...linhasValidas]
    comErro[1] = [...(linhasValidas[1] ?? [])]
    comErro[1][6] = '12/11/2026 20:00'
    const r = validarLinhas(comErro, m, catalogos, new Set())
    expect(r.erros.some((e) => e.coluna === 'MONTAGEM')).toBe(true)
  })

  it('público com ponto de milhar é aceito; texto é rejeitado', () => {
    const m = mapearCabecalho(CABECALHO)
    const comErro = [...linhasValidas]
    comErro[0] = [...(linhasValidas[0] ?? [])]
    comErro[0][11] = 'muito'
    const r = validarLinhas(comErro, m, catalogos, new Set())
    expect(r.erros.some((e) => e.coluna === 'PUBLICO_ESTIMADO')).toBe(true)
    expect(r.validas.some((v) => v.registro.publico_estimado === 300)).toBe(true)
  })

  it('público vazio é aceito como não informado (null)', () => {
    const m = mapearCabecalho(CABECALHO)
    const semPublico = [...linhasValidas]
    semPublico[0] = [...(linhasValidas[0] ?? [])]
    semPublico[0][11] = ''
    const r = validarLinhas(semPublico, m, catalogos, new Set())
    expect(r.erros).toHaveLength(0)
    expect(r.validas).toHaveLength(2)
    expect(r.validas[0]?.registro.publico_estimado).toBeNull()
  })
})
