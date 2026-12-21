import { describe, expect, it } from 'vitest'
import {
  aplicarExcecaoLocal,
  bairrosDoTexto,
  chaveComparacao,
  chaveLocal,
  derivarTipoEspaco,
  eGrandePorte,
  normalizeText,
  paraCaixaAlta,
  semAcentos,
} from './normalizacao'
import type { ExcecaoLocal } from '@/types/catalogo'
import type { TipoEspaco } from '@/types/catalogo'

describe('paraCaixaAlta', () => {
  it('converte para caixa alta, trim e espaços internos únicos', () => {
    expect(paraCaixaAlta('  festival de    inverno ')).toBe('FESTIVAL DE INVERNO')
  })
})

describe('semAcentos / normalizeText / chaveComparacao', () => {
  it('remove acentos mantendo a caixa', () => {
    expect(semAcentos('JATIÚCA')).toBe('JATIUCA')
  })

  it('normaliza para busca: minúsculo, sem acentos e sem espaços sobrando', () => {
    expect(normalizeText('  JATIÚCA  ')).toBe('jatiuca')
    expect(normalizeText('Jaraguá')).toBe('jaragua')
    expect(normalizeText('  Ponta   Verde ')).toBe('ponta verde')
  })

  it('chave de comparação ignora caixa e acentos', () => {
    expect(chaveComparacao('  Ponta Verde ')).toBe('PONTA VERDE')
    expect(chaveComparacao('CENTRÔ')).toBe('CENTRO')
  })
})

describe('bairrosDoTexto', () => {
  it('separa trajetos por vírgula e normaliza cada bairro', () => {
    expect(bairrosDoTexto('PAJUÇARA, Ponta Verde , JATIÚCA')).toEqual([
      'PAJUCARA',
      'PONTA VERDE',
      'JATIUCA',
    ])
  })

  it('ignora segmentos vazios e repetições', () => {
    expect(bairrosDoTexto('CENTRO, , centro,  ')).toEqual(['CENTRO'])
  })
})

describe('chaveLocal', () => {
  it('expande abreviações e descarta o complemento', () => {
    expect(chaveLocal('Av. Duque de Caxias, 100')).toBe('AVENIDA DUQUE DE CAXIAS 100')
  })

  it('mantém logradouro e número, sem o resto do endereço', () => {
    expect(chaveLocal('Escola Municipal X, Rua Y')).toBe('ESCOLA MUNICIPAL X')
  })

  it('trata "s/n" e pontuação', () => {
    expect(chaveLocal('Rua do Sossego, s/n')).toBe('RUA DO SOSSEGO')
  })

  it('grafias distintas do mesmo lugar unem pela normalização', () => {
    expect(chaveLocal('pça. Getúlio Vargas, 50')).toBe(
      chaveLocal('PRAÇA GETULIO VARGAS 50'),
    )
  })

  it('aplica exceção de local quando a normalização não une', () => {
    const chave = chaveLocal('Terminal de integração, 1')
    const excecoes: readonly ExcecaoLocal[] = [
      {
        id: '1',
        chaveOrigem: 'TERMINAL DE INTEGRACAO 1',
        chaveDestino: 'TERMINAL INTEGRACAO',
      },
    ]
    const resultado = aplicarExcecaoLocal(chave, excecoes)
    expect(resultado).toBe('TERMINAL INTEGRACAO')
  })

  it('segue cadeia de exceções até a chave final', () => {
    const chave = chaveLocal('Buraco da Bruxa')
    const excecoes: readonly ExcecaoLocal[] = [
      {
        id: '1',
        chaveOrigem: 'BURACO DA BRUXA',
        chaveDestino: 'BAR BURACO DA BRUXA',
      },
      {
        id: '2',
        chaveOrigem: 'BAR BURACO DA BRUXA',
        chaveDestino: 'BAR BURACO DA BRUXA ANTIGO',
      },
    ]
    expect(aplicarExcecaoLocal(chave, excecoes)).toBe('BAR BURACO DA BRUXA ANTIGO')
  })

  it('não entra em laço quando o catálogo tem um ciclo', () => {
    const excecoes: readonly ExcecaoLocal[] = [
      { id: '1', chaveOrigem: 'A', chaveDestino: 'B' },
      { id: '2', chaveOrigem: 'B', chaveDestino: 'A' },
    ]
    expect(aplicarExcecaoLocal('A', excecoes)).toBe('A')
  })
})

describe('derivarTipoEspaco', () => {
  const catalogo: readonly TipoEspaco[] = [
    { id: '1', nome: 'RUA', palavrasChave: ['RUA', 'R.'] },
    { id: '2', nome: 'AVENIDA', palavrasChave: ['AVENIDA', 'AV.'] },
    { id: '3', nome: 'PRAÇA', palavrasChave: ['PRAÇA', 'PÇA'] },
    { id: '4', nome: 'ESCOLA', palavrasChave: ['ESCOLA'] },
    { id: '5', nome: 'ORLA', palavrasChave: ['ORLA'] },
  ]

  it('reconhece a abreviação no início do endereço', () => {
    expect(derivarTipoEspaco('AV. DUQUE DE CAXIAS, 100', catalogo)).toBe('AVENIDA')
  })

  it('vale o início do endereço, não a primeira palavra-chave no meio', () => {
    expect(derivarTipoEspaco('ESCOLA MUNICIPAL X, RUA Y', catalogo)).toBe('ESCOLA')
  })

  it('sem correspondência resulta em OUTROS', () => {
    expect(derivarTipoEspaco('RALF NASCIMENTO, 30', catalogo)).toBe('OUTROS')
  })
})

describe('eGrandePorte', () => {
  it('limiar de 500 pessoas', () => {
    expect(eGrandePorte(500)).toBe(true)
    expect(eGrandePorte(499)).toBe(false)
  })

  it('público vazio resulta em falso', () => {
    expect(eGrandePorte(null)).toBe(false)
  })
})
